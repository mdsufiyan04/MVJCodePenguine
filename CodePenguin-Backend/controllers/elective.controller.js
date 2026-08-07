/**
 * elective.controller.js
 *
 * Elective management — cross-department classes with their own student lists.
 *
 * Visibility rules (enforced here, not in routes):
 *   super_admin  → all electives in the org
 *   admin        → all electives in their department (dept_id match via departments table)
 *   faculty      → electives they created (created_by = uid)
 *                  OR assigned to (elective_faculty.user_id = uid)
 *
 * Mutation gating (createElectiveGated, updateElectiveGated, manageStudentsGated):
 *   admin / super_admin → always allowed
 *   faculty             → only if manage_electives in user_permission_overrides
 */

const globalPool = require("../config/db");

// ── Permission helper ────────────────────────────────────────────────
async function hasPerm(orgPool, userId, permName) {
    try {
        const res = await orgPool.query(
            `SELECT permissions FROM user_permission_overrides WHERE user_id = $1 LIMIT 1`,
            [userId]
        );
        if (res.rowCount === 0) return false;
        const perms = res.rows[0].permissions;
        return Array.isArray(perms) ? perms.includes(permName) : false;
    } catch {
        return false;
    }
}

// ── Gating middleware (admin/super_admin OR faculty with manage_electives) ─
async function gateElectiveWrite(req, res, next) {
    if (req.role === "super_admin" || req.role === "admin") return next();
    if (req.role === "faculty") {
        const ok = await hasPerm(req.orgPool, req.user.uid, "manage_electives");
        if (ok) return next();
    }
    return res.status(403).json({
        message: "Permission denied: manage_electives required",
    });
}

// Gated middleware combinations (also exported in module.exports below)
const createElectiveGated = [gateElectiveWrite, createElective];
const updateElectiveGated = [gateElectiveWrite, updateElective];
const manageStudentsGated = gateElectiveWrite;

// ── Helper: resolve or create global user by email ───────────────────
async function resolveGlobalUser(email, fullName) {
    const normalizedEmail = email.toLowerCase().trim();
    const existing = await globalPool.query(
        "SELECT id FROM users WHERE email = $1", [normalizedEmail]
    );
    if (existing.rowCount > 0) {
        const userId = existing.rows[0].id;
        if (fullName) await globalPool.query(
            "UPDATE users SET name = $1 WHERE id = $2", [fullName.trim(), userId]
        );
        return userId;
    }
    const newUser = await globalPool.query(
        `INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id`,
        [normalizedEmail, fullName?.trim() || null]
    );
    return newUser.rows[0].id;
}

// ──────────────────────────────────────────────
// GET /api/org/electives
// ──────────────────────────────────────────────
async function listElectives(req, res) {
    try {
        let query, params;

        if (req.role === "super_admin") {
            // All electives in the org
            query = `
                SELECT e.*,
                    (SELECT COUNT(*) FROM elective_students es WHERE es.elective_id = e.id) AS student_count
                FROM electives e
                ORDER BY e.created_at DESC
            `;
            params = [];

        } else if (req.role === "admin") {
            // All electives in their department
            // req.deptId = dept code from organization_members.department
            // Match against departments table to get the UUID, then filter electives
            query = `
                SELECT e.*,
                    (SELECT COUNT(*) FROM elective_students es WHERE es.elective_id = e.id) AS student_count
                FROM electives e
                LEFT JOIN departments d ON d.id = e.dept_id
                WHERE d.code = $1 OR e.dept_id IS NULL
                ORDER BY e.created_at DESC
            `;
            params = [req.deptId];

        } else {
            // Faculty — only electives they created OR are assigned to
            query = `
                SELECT e.*,
                    (SELECT COUNT(*) FROM elective_students es WHERE es.elective_id = e.id) AS student_count
                FROM electives e
                WHERE e.created_by = $1
                   OR e.id IN (SELECT elective_id FROM elective_faculty WHERE user_id = $1)
                ORDER BY e.created_at DESC
            `;
            params = [req.user.uid];
        }

        const result = await req.orgPool.query(query, params);
        return res.status(200).json({ electives: result.rows });
    } catch (err) {
        console.error("listElectives error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/org/electives/:electiveId
// ──────────────────────────────────────────────
async function getElective(req, res) {
    const { electiveId } = req.params;
    try {
        const result = await req.orgPool.query(
            `SELECT e.*,
                (SELECT COUNT(*) FROM elective_students es WHERE es.elective_id = e.id) AS student_count
             FROM electives e WHERE e.id = $1`,
            [electiveId]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Elective not found" });
        return res.status(200).json({ elective: result.rows[0] });
    } catch (err) {
        console.error("getElective error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/org/electives
// (called via createElectiveGated middleware)
// ──────────────────────────────────────────────
async function createElective(req, res) {
    const { name, code, dept_id } = req.body;
    if (!name) return res.status(400).json({ message: "name is required" });

    try {
        const result = await req.orgPool.query(
            `INSERT INTO electives (name, code, dept_id, created_by)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [name.trim(), code?.trim() || null, dept_id || null, req.user.uid]
        );
        const elective = result.rows[0];

        // Auto-assign creator to elective_faculty ONLY if they are faculty.
        // super_admin and admin already see all electives via their listElectives query —
        // adding them here would make them appear as "assigned faculty" in the UI which is misleading.
        if (req.role === "faculty") {
            try {
                await req.orgPool.query(
                    `INSERT INTO elective_faculty (elective_id, user_id, added_by)
                     VALUES ($1, $2, $2)
                     ON CONFLICT (elective_id, user_id) DO NOTHING`,
                    [elective.id, req.user.uid]
                );
            } catch (e) {
                // Non-fatal — elective_faculty table may not exist yet (pre-migration)
                console.warn("elective_faculty insert skipped:", e.message);
            }
        }

        return res.status(201).json({ message: "Elective created", elective });
    } catch (err) {
        console.error("createElective error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PUT /api/org/electives/:electiveId
// ──────────────────────────────────────────────
async function updateElective(req, res) {
    const { electiveId } = req.params;
    const { name, code, dept_id } = req.body;
    try {
        const result = await req.orgPool.query(
            `UPDATE electives
             SET name = COALESCE($1, name),
                 code = COALESCE($2, code),
                 dept_id = COALESCE($3, dept_id),
                 updated_at = now()
             WHERE id = $4
             RETURNING *`,
            [name?.trim() || null, code?.trim() || null, dept_id || null, electiveId]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Elective not found" });
        return res.status(200).json({ message: "Elective updated", elective: result.rows[0] });
    } catch (err) {
        console.error("updateElective error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// DELETE /api/org/electives/:electiveId
// ──────────────────────────────────────────────
async function deleteElective(req, res) {
    const { electiveId } = req.params;
    try {
        const result = await req.orgPool.query(
            "DELETE FROM electives WHERE id = $1 RETURNING id", [electiveId]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Elective not found" });
        return res.status(200).json({ message: "Elective deleted" });
    } catch (err) {
        console.error("deleteElective error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/org/electives/:electiveId/students
// ──────────────────────────────────────────────
async function addStudent(req, res) {
    const { electiveId } = req.params;
    const { usn, fullname, full_name, phone, phone_number, email, dept_code } = req.body;
    const name = fullname || full_name;
    const phoneVal = phone || phone_number;

    if (!email) return res.status(400).json({ message: "email is required" });

    // dept_code is optional — if provided, validate it; if not, store null
    const normalizedDept = dept_code ? dept_code.trim().toUpperCase() : null;

    try {
        const elective = await req.orgPool.query(
            "SELECT id FROM electives WHERE id = $1", [electiveId]
        );
        if (elective.rowCount === 0) return res.status(404).json({ message: "Elective not found" });

        // Only validate dept_code if it was provided
        if (normalizedDept) {
            const deptCheck = await req.orgPool.query(
                "SELECT code FROM departments WHERE code = $1", [normalizedDept]
            );
            if (deptCheck.rowCount === 0) {
                return res.status(400).json({
                    message: `Invalid dept_code '${normalizedDept}'. Must match an existing department.`,
                });
            }
        }

        const studentId = await resolveGlobalUser(email, name);

        // Grant org membership so the student can access org-scoped API routes
        // (getMyAssessments, startAssessment, takeAssessment, submitAssessment, etc.).
        // ON CONFLICT DO NOTHING is idempotent — existing members are unaffected.
        await globalPool.query(
            `INSERT INTO organization_members (user_id, organization_id, role, is_active)
             VALUES ($1, $2, 'student', true)
             ON CONFLICT (user_id, organization_id) DO NOTHING`,
            [studentId, req.orgId]
        );

        const result = await req.orgPool.query(
            `INSERT INTO elective_students (elective_id, student_id, usn, full_name, phone, dept_code)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (elective_id, student_id) DO UPDATE
               SET usn       = COALESCE($3, elective_students.usn),
                   full_name = COALESCE($4, elective_students.full_name),
                   phone     = COALESCE($5, elective_students.phone),
                   dept_code = COALESCE($6, elective_students.dept_code)
             RETURNING *`,
            [electiveId, studentId, usn?.toUpperCase() || null, name?.trim() || null, phoneVal || null, normalizedDept]
        );
        return res.status(201).json({ message: "Student added to elective", student: result.rows[0] });
    } catch (err) {
        console.error("addStudent (elective) error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/org/electives/:electiveId/students/bulk
// ──────────────────────────────────────────────
async function bulkAddStudents(req, res) {
    const { electiveId } = req.params;
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0) {
        return res.status(400).json({ message: "students array is required and must not be empty" });
    }

    try {
        const elective = await req.orgPool.query(
            "SELECT id FROM electives WHERE id = $1", [electiveId]
        );
        if (elective.rowCount === 0) return res.status(404).json({ message: "Elective not found" });

        // Pre-fetch all valid dept codes once for efficient validation
        const deptRes = await req.orgPool.query("SELECT code FROM departments");
        const validDeptCodes = new Set(deptRes.rows.map(r => r.code));

        const results = { total: students.length, success: 0, failed: 0, errors: [] };

        for (let i = 0; i < students.length; i++) {
            const s = students[i];
            const name     = s.fullname || s.full_name;
            const phoneVal = s.phone || s.phone_number;
            const email    = s.email?.toLowerCase().trim();
            const usn      = s.usn?.toUpperCase().trim();
            // dept_code is optional — null if missing/empty
            const deptCode = s.dept_code?.trim() ? s.dept_code.trim().toUpperCase() : null;

            const rowErrors = [];
            if (!email) rowErrors.push("Missing email");
            // Only validate dept_code if provided
            if (deptCode && !validDeptCodes.has(deptCode))
                rowErrors.push(`Invalid dept_code '${deptCode}' — not found in departments table`);

            if (rowErrors.length > 0) {
                results.errors.push({ index: i, usn: usn || email || "N/A", reasons: rowErrors });
                results.failed++;
                continue;
            }

            try {
                const studentId = await resolveGlobalUser(email, name);

                // Grant org membership so the student can access org-scoped API routes.
                await globalPool.query(
                    `INSERT INTO organization_members (user_id, organization_id, role, is_active)
                     VALUES ($1, $2, 'student', true)
                     ON CONFLICT (user_id, organization_id) DO NOTHING`,
                    [studentId, req.orgId]
                );

                await req.orgPool.query(
                    `INSERT INTO elective_students (elective_id, student_id, usn, full_name, phone, dept_code)
                     VALUES ($1, $2, $3, $4, $5, $6)
                     ON CONFLICT (elective_id, student_id) DO UPDATE
                       SET usn       = COALESCE($3, elective_students.usn),
                           full_name = COALESCE($4, elective_students.full_name),
                           phone     = COALESCE($5, elective_students.phone),
                           dept_code = COALESCE($6, elective_students.dept_code)`,
                    [electiveId, studentId, usn || null, name?.trim() || null, phoneVal || null, deptCode]
                );
                results.success++;
            } catch (err) {
                results.errors.push({ index: i, usn: usn || email || "N/A", reasons: [err.message] });
                results.failed++;
            }
        }

        return res.status(200).json({
            message: `Bulk enroll complete. ${results.success}/${results.total} students added.`,
            results,
        });
    } catch (err) {
        console.error("bulkAddStudents (elective) error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/org/electives/:electiveId/students
// ──────────────────────────────────────────────
async function listStudents(req, res) {
    const { electiveId } = req.params;
    try {
        const elective = await req.orgPool.query(
            "SELECT id, name, code FROM electives WHERE id = $1", [electiveId]
        );
        if (elective.rowCount === 0) return res.status(404).json({ message: "Elective not found" });

        const result = await req.orgPool.query(
            `SELECT es.id, es.student_id, es.usn, es.full_name, es.phone, es.enrolled_at, es.dept_code
             FROM elective_students es
             WHERE es.elective_id = $1
             ORDER BY es.usn ASC NULLS LAST`,
            [electiveId]
        );

        const studentIds = result.rows.map(r => r.student_id);
        let globalMap = {};
        if (studentIds.length > 0) {
            const globalResult = await globalPool.query(
                `SELECT id, email, name FROM users WHERE id = ANY($1)`, [studentIds]
            );
            for (const u of globalResult.rows) globalMap[u.id] = { email: u.email, name: u.name };
        }

        const students = result.rows.map(s => {
            const g = globalMap[s.student_id] || {};
            const resolvedName = s.full_name || g.name || null;
            return {
                id: s.student_id, _rowId: s.id, studentId: s.student_id,
                usn: s.usn, fullName: resolvedName, fullname: resolvedName, full_name: resolvedName,
                email: g.email || null, phone: s.phone, enrolledAt: s.enrolled_at,
                dept_code: s.dept_code || null,
            };
        });

        return res.status(200).json({ elective: elective.rows[0], students });
    } catch (err) {
        console.error("listStudents (elective) error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// DELETE /api/org/electives/:electiveId/students/:studentId
// ──────────────────────────────────────────────
async function removeStudent(req, res) {
    const { electiveId, studentId } = req.params;
    try {
        const result = await req.orgPool.query(
            `DELETE FROM elective_students WHERE elective_id = $1 AND student_id = $2 RETURNING *`,
            [electiveId, studentId]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Student not found in this elective" });
        return res.status(200).json({ message: "Student removed from elective" });
    } catch (err) {
        console.error("removeStudent (elective) error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/org/electives/:electiveId/faculty
// Admin/super_admin: list faculty assigned to this elective
// ──────────────────────────────────────────────
async function listElectiveFaculty(req, res) {
    const { electiveId } = req.params;
    try {
        const result = await req.orgPool.query(
            `SELECT ef.user_id, ef.added_at
             FROM elective_faculty ef
             WHERE ef.elective_id = $1
             ORDER BY ef.added_at ASC`,
            [electiveId]
        );
        const userIds = result.rows.map(r => r.user_id);
        let globalMap = {};
        if (userIds.length > 0) {
            const gRes = await globalPool.query(
                "SELECT id, name, email FROM users WHERE id = ANY($1)", [userIds]
            );
            for (const u of gRes.rows) globalMap[u.id] = { name: u.name, email: u.email };
        }
        const faculty = result.rows.map(r => ({
            userId: r.user_id,
            addedAt: r.added_at,
            ...(globalMap[r.user_id] || {}),
        }));
        return res.status(200).json({ faculty });
    } catch (err) {
        console.error("listElectiveFaculty error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/org/electives/:electiveId/faculty
// Body: { user_id }
// ──────────────────────────────────────────────
async function assignFaculty(req, res) {
    const { electiveId } = req.params;
    const { user_id } = req.body;
    if (!user_id) return res.status(400).json({ message: "user_id is required" });

    try {
        await req.orgPool.query(
            `INSERT INTO elective_faculty (elective_id, user_id, added_by)
             VALUES ($1, $2, $3)
             ON CONFLICT (elective_id, user_id) DO NOTHING`,
            [electiveId, user_id, req.user.uid]
        );
        return res.status(200).json({ message: "Faculty assigned to elective" });
    } catch (err) {
        console.error("assignFaculty error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// DELETE /api/org/electives/:electiveId/faculty/:userId
// ──────────────────────────────────────────────
async function removeFaculty(req, res) {
    const { electiveId, userId } = req.params;
    try {
        const result = await req.orgPool.query(
            `DELETE FROM elective_faculty WHERE elective_id = $1 AND user_id = $2 RETURNING *`,
            [electiveId, userId]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Faculty not assigned to this elective" });
        return res.status(200).json({ message: "Faculty removed from elective" });
    } catch (err) {
        console.error("removeFaculty error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/electives/:electiveId/assessments
 *
 * Assign an existing assessment to an elective and auto-invite all current
 * elective students into assessment_invitees — exactly the same approach
 * used by assignAssessmentToClasses in class.controller.js.
 *
 * After this call, elective students appear on /my without any special JOIN:
 * their email/user_id is already in assessment_invitees.
 *
 * When new students are added to the elective later, call this endpoint again
 * (it is idempotent — ON CONFLICT DO NOTHING on both tables).
 */
async function assignAssessmentToElective(req, res) {
    if (!req.orgPool) return res.status(400).json({ message: "No org context" });

    const { electiveId } = req.params;
    const { assessment_id } = req.body;

    if (!assessment_id) {
        return res.status(400).json({ message: "assessment_id is required" });
    }

    try {
        // ── 1. Link assessment → elective ──────────────────────────────────
        const linkResult = await req.orgPool.query(
            `INSERT INTO elective_assessments (elective_id, assessment_id)
             VALUES ($1, $2)
             ON CONFLICT (elective_id, assessment_id) DO NOTHING
             RETURNING *`,
            [electiveId, assessment_id]
        );

        // ── 2. Auto-invite all current elective students → assessment_invitees ──
        // Mirrors class.controller.js assignAssessmentToClasses (line 824-843).
        // This means /my and the middleware find them via the normal email path —
        // no special elective JOIN needed anywhere.
        const students = await req.orgPool.query(
            `SELECT es.student_id, es.full_name AS stored_name
             FROM elective_students es
             WHERE es.elective_id = $1`,
            [electiveId]
        );

        // Build a map of stored names keyed by student_id
        const nameMap = Object.fromEntries(
            students.rows.map(r => [r.student_id, r.stored_name])
        );

        // Look up emails from the global DB for all elective students
        const studentIds = students.rows.map(r => r.student_id);
        let emailMap = {};
        if (studentIds.length > 0) {
            const globalUsers = await globalPool.query(
                `SELECT id, LOWER(email) AS email, name FROM users WHERE id = ANY($1::uuid[])`,
                [studentIds]
            );
            for (const u of globalUsers.rows) {
                emailMap[u.id] = { email: u.email, name: u.name };
            }
        }

        let totalInvited = 0;
        for (const s of students.rows) {
            try {
                const globalInfo  = emailMap[s.student_id] || {};
                const emailVal    = globalInfo.email || null;
                const fullNameVal = nameMap[s.student_id] || globalInfo.name || null;

                // Insert with full email + metadata — same as resolveInviteesToEmails for elective_ids.
                // Conflict on email (preferred) or fall back to user_id so existing rows are not duplicated.
                if (emailVal) {
                    await req.orgPool.query(
                        `INSERT INTO assessment_invitees
                             (assessment_id, email, user_id, full_name, source, source_id, status)
                         VALUES ($1, $2, $3, $4, 'elective', $5, 'invited')
                         ON CONFLICT (assessment_id, LOWER(email)) WHERE email IS NOT NULL DO UPDATE
                           SET user_id   = EXCLUDED.user_id,
                               full_name = COALESCE(EXCLUDED.full_name, assessment_invitees.full_name),
                               source    = EXCLUDED.source,
                               source_id = EXCLUDED.source_id`,
                        [assessment_id, emailVal, s.student_id, fullNameVal, electiveId]
                    );
                } else {
                    // Fallback: email not yet known — insert by user_id only
                    await req.orgPool.query(
                        `INSERT INTO assessment_invitees (assessment_id, user_id, full_name, source, source_id, status)
                         VALUES ($1, $2, $3, 'elective', $4, 'invited')
                         ON CONFLICT (assessment_id, user_id) DO NOTHING`,
                        [assessment_id, s.student_id, fullNameVal, electiveId]
                    );
                }
                totalInvited++;
            } catch (invErr) {
                console.warn(`Could not invite elective student ${s.student_id}:`, invErr.message);
            }
        }

        const alreadyLinked = linkResult.rowCount === 0;
        return res.status(201).json({
            message: alreadyLinked
                ? `Assessment already assigned — re-synced ${totalInvited} student invite(s)`
                : `Assessment assigned to elective, ${totalInvited} student(s) invited`,
            electiveId,
            assessmentId: assessment_id,
            invitedCount: totalInvited,
        });
    } catch (err) {
        console.error("assignAssessmentToElective error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}


module.exports = {
    // middleware exports (gated)
    createElectiveGated: [gateElectiveWrite, createElective],
    updateElectiveGated: [gateElectiveWrite, updateElective],
    manageStudentsGated: gateElectiveWrite,

    // route handlers
    listElectives,
    getElective,
    createElective,
    updateElective,
    deleteElective,
    addStudent,
    bulkAddStudents,
    listStudents,
    removeStudent,
    listElectiveFaculty,
    assignFaculty,
    removeFaculty,
    assignAssessmentToElective,   // ← NEW
};

