/**
 * class.controller.js
 *
 * Org-scoped class management endpoints.
 * Supports full CRUD for classes, student enrollment, and assessment assignment.
 */

const globalPool = require("../config/db");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireOrgPool(req, res) {
    if (!req.orgPool) {
        res.status(400).json({ message: "Organization database not provisioned" });
        return false;
    }
    return true;
}

/**
 * syncAssessmentDept — called after class assignments change.
 * Only updates dept_id for super_admin assessments (dept_id IS NULL means SA-created).
 * Derives unique dept IDs from all currently assigned classes.
 *   - Single dept  → stamps dept_id = that dept
 *   - Multi-dept   → leaves dept_id = NULL (admins see it via the class-join query)
 *   - No classes   → leaves dept_id = NULL
 */
async function syncAssessmentDept(pool, assessmentId) {
    try {
        // Only touch SA assessments (dept_id IS NULL = SA created, not yet dept-tagged)
        const check = await pool.query(
            `SELECT created_by_role FROM assessments WHERE id = $1`,
            [assessmentId]
        );
        // We check created_by_role if available; otherwise sync anyway (safe)
        // safeToSync = true for all assessments — admin/faculty already have dept_id set
        // so updating it to null (multi-dept) would be wrong. Let's only sync when dept_id IS NULL.
        const deptCheck = await pool.query(
            `SELECT dept_id FROM assessments WHERE id = $1`,
            [assessmentId]
        );
        const currentDeptId = deptCheck.rows[0]?.dept_id;

        // If already has a dept_id (admin/faculty assessment) — don't touch it
        if (currentDeptId !== null) return;

        // Resolve unique depts from assigned classes
        const result = await pool.query(
            `SELECT DISTINCT d.id AS dept_id
             FROM class_assessments ca
             JOIN classes c ON c.id = ca.class_id
             JOIN departments d ON d.code = c.dept_code
             WHERE ca.assessment_id = $1`,
            [assessmentId]
        );

        if (result.rowCount === 1) {
            // Single dept — stamp it
            await pool.query(
                `UPDATE assessments SET dept_id = $1 WHERE id = $2`,
                [result.rows[0].dept_id, assessmentId]
            );
        }
        // Multi-dept or no classes → leave dept_id NULL (visible via class-join EXISTS logic)
    } catch (err) {
        console.warn(`syncAssessmentDept warning: ${err.message}`);
    }
}

// ══════════════════════════════════════════════
//  CLASS CRUD
// ══════════════════════════════════════════════

/**
 * GET /api/org/classes
 *
 * - super_admin: all classes in the org
 * - admin / faculty: only classes in their department (req.deptId)
 */
async function getClasses(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const isSuperAdmin = req.role === "super_admin";
        const deptCode = req.deptId; // set by orgRoleMiddleware from organization_members.department

        let query, params;

        if (isSuperAdmin || !deptCode) {
            // Super admin OR member with no dept set → return all classes
            query = `
                SELECT
                    c.id,
                    c.dept_code,
                    d.name AS department_name,
                    c.semester,
                    c.section,
                    c.is_active,
                    c.created_at,
                    COUNT(cs.student_id) AS total_students
                FROM classes c
                LEFT JOIN departments d ON d.code = c.dept_code
                LEFT JOIN class_students cs ON cs.class_id = c.id
                GROUP BY c.id, c.dept_code, d.name, c.semester, c.section, c.is_active, c.created_at
                ORDER BY c.dept_code ASC, c.semester DESC, c.section ASC
            `;
            params = [];
        } else {
            // Admin / Faculty → only their department's classes
            query = `
                SELECT
                    c.id,
                    c.dept_code,
                    d.name AS department_name,
                    c.semester,
                    c.section,
                    c.is_active,
                    c.created_at,
                    COUNT(cs.student_id) AS total_students
                FROM classes c
                LEFT JOIN departments d ON d.code = c.dept_code
                LEFT JOIN class_students cs ON cs.class_id = c.id
                WHERE c.dept_code = $1
                GROUP BY c.id, c.dept_code, d.name, c.semester, c.section, c.is_active, c.created_at
                ORDER BY c.semester DESC, c.section ASC
            `;
            params = [deptCode];
        }

        const result = await req.orgPool.query(query, params);

        const classes = result.rows.map((row) => ({
            id: row.id,
            deptCode: row.dept_code,
            departmentName: row.department_name,
            semester: row.semester,
            section: row.section,
            isActive: row.is_active,
            totalStudents: parseInt(row.total_students, 10),
            createdAt: row.created_at,
        }));

        return res.status(200).json({ classes });
    } catch (err) {
        console.error("getClasses error:", err.message);
        return res.status(500).json({ message: "Internal server error", debug: err.message });
    }
}


/**
 * POST /api/org/classes
 */
async function createClass(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { dept_code, semester, section } = req.body;
        if (!dept_code || !semester || !section) {
            return res.status(400).json({ message: "dept_code, semester, and section are required" });
        }

        const sem = parseInt(semester, 10);
        if (isNaN(sem) || sem < 1 || sem > 8) {
            return res.status(400).json({ message: "semester must be between 1 and 8" });
        }

        const sec = section.trim().toUpperCase();
        if (!/^[A-Z]$/.test(sec)) {
            return res.status(400).json({ message: "section must be a single letter A-Z" });
        }

        const code = dept_code.trim().toUpperCase();

        // Validate dept_code exists
        const deptCheck = await req.orgPool.query(
            "SELECT code FROM departments WHERE code = $1", [code]
        );
        if (deptCheck.rowCount === 0) {
            return res.status(400).json({ message: `Invalid department code '${code}'. Create the department first.` });
        }

        const className = `${code} ${sem}${sec}`;
        const result = await req.orgPool.query(
            `INSERT INTO classes (name, dept_code, semester, section, created_by)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [className, code, sem, sec, req.user.uid]
        );

        return res.status(201).json({ message: "Class created", class: result.rows[0] });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: `Class ${req.body.dept_code} Sem-${req.body.semester} Section-${req.body.section} already exists` });
        }
        console.error("createClass error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/classes/:classId
 */
async function getClassById(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        const result = await req.orgPool.query(
            `SELECT c.*, d.name AS department_name, COUNT(cs.student_id) AS total_students
             FROM classes c
             LEFT JOIN departments d ON d.code = c.dept_code
             LEFT JOIN class_students cs ON cs.class_id = c.id
             WHERE c.id = $1
             GROUP BY c.id, d.name`,
            [classId]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Class not found" });
        }

        const row = result.rows[0];
        return res.status(200).json({
            class: {
                id: row.id,
                deptCode: row.dept_code,
                departmentName: row.department_name,
                semester: row.semester,
                section: row.section,
                isActive: row.is_active,
                totalStudents: parseInt(row.total_students, 10),
                createdAt: row.created_at,
            },
        });
    } catch (err) {
        console.error("getClassById error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/classes/:classId
 */
async function updateClass(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        const fieldMap = {
            dept_code: "dept_code",
            semester: "semester",
            section: "section",
            isActive: "is_active",
        };

        const setClauses = [];
        const params = [];
        let idx = 1;

        for (const [key, dbCol] of Object.entries(fieldMap)) {
            if (req.body[key] !== undefined) {
                setClauses.push(`${dbCol} = $${idx++}`);
                params.push(req.body[key]);
            }
        }

        if (setClauses.length === 0) {
            return res.status(400).json({ message: "No fields to update" });
        }

        // If dept_code is being updated, validate it
        if (req.body.dept_code) {
            const deptCheck = await req.orgPool.query(
                "SELECT code FROM departments WHERE code = $1", [req.body.dept_code.toUpperCase()]
            );
            if (deptCheck.rowCount === 0) {
                return res.status(400).json({ message: `Invalid department code '${req.body.dept_code}'` });
            }
        }

        params.push(classId);
        const result = await req.orgPool.query(
            `UPDATE classes SET ${setClauses.join(", ")}
             WHERE id = $${idx}
             RETURNING *`,
            params
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Class not found" });
        }

        return res.status(200).json({ message: "Class updated", class: result.rows[0] });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: "A class with that dept_code + semester + section already exists" });
        }
        console.error("updateClass error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/classes/:classId
 */
async function deleteClass(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        // Verify the class exists first
        const classCheck = await req.orgPool.query(
            `SELECT id, dept_code, semester, section FROM classes WHERE id = $1`,
            [classId]
        );
        if (classCheck.rowCount === 0) {
            return res.status(404).json({ message: "Class not found" });
        }

        // Step 1: Remove class-student mappings ONLY (never delete users)
        await req.orgPool.query(
            `DELETE FROM class_students WHERE class_id = $1`,
            [classId]
        );

        // Step 2: Remove assignments linked to this class (if any)
        await req.orgPool.query(
            `DELETE FROM assessment_assignments WHERE class_id = $1`,
            [classId]
        ).catch(() => {}); // silently skip if table doesn't exist yet

        // Step 3: Delete the class itself
        await req.orgPool.query(
            `DELETE FROM classes WHERE id = $1`,
            [classId]
        );

        const deleted = classCheck.rows[0];
        return res.status(200).json({
            message: "Class deleted. Student accounts are preserved and can be re-enrolled.",
            class: deleted,
        });
    } catch (err) {
        console.error("deleteClass error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ══════════════════════════════════════════════
//  STUDENT ENROLLMENT
// ══════════════════════════════════════════════

/**
 * GET /api/org/classes/:classId/students
 */
async function getClassStudents(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        // Verify class exists
        const classResult = await req.orgPool.query(
            `SELECT c.id, c.dept_code, c.semester, c.section, d.name AS department_name
             FROM classes c
             LEFT JOIN departments d ON d.code = c.dept_code
             WHERE c.id = $1`,
            [classId]
        );

        if (classResult.rowCount === 0) {
            return res.status(404).json({ message: "Class not found" });
        }

        const classInfo = classResult.rows[0];

        // Get student profiles from org DB
        const studentsResult = await req.orgPool.query(
            `SELECT
                sp.user_id AS id,
                sp.usn,
                sp.branch AS department,
                sp.semester,
                sp.section,
                sp.phone AS phone_number,
                cs.enrolled_at
             FROM class_students cs
             JOIN org_student_profiles sp ON sp.user_id = cs.student_id
             WHERE cs.class_id = $1
             ORDER BY sp.usn ASC`,
            [classId]
        );

        // Get user details (name, email) from global DB
        const studentIds = studentsResult.rows.map((s) => s.id);

        let userMap = {};
        if (studentIds.length > 0) {
            const placeholders = studentIds.map((_, i) => `$${i + 1}`).join(", ");
            const usersResult = await globalPool.query(
                `SELECT id, name AS full_name, email FROM users WHERE id IN (${placeholders})`,
                studentIds
            );
            for (const u of usersResult.rows) {
                userMap[u.id] = { full_name: u.full_name, email: u.email };
            }
        }

        const students = studentsResult.rows.map((s) => ({
            id: s.id,
            usn: s.usn,
            fullName: userMap[s.id]?.full_name || "",
            email: userMap[s.id]?.email || "",
            phoneNumber: s.phone_number || "",
            department: s.department,
            semester: s.semester,
            section: s.section,
            enrolledAt: s.enrolled_at,
        }));

        return res.status(200).json({
            class: {
                id: classInfo.id,
                deptCode: classInfo.dept_code,
                departmentName: classInfo.department_name,
                semester: classInfo.semester,
                section: classInfo.section,
                totalStudents: students.length,
            },
            students,
        });
    } catch (err) {
        console.error("getClassStudents error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/classes/:classId/students
 * Add students to a class.
 * Body: { "studentIds": ["uuid1", "uuid2", ...] }
 */
async function addStudentsToClass(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        const { studentIds } = req.body;
        if (!Array.isArray(studentIds) || studentIds.length === 0) {
            return res.status(400).json({ message: "studentIds array is required" });
        }

        const added = [];
        for (const studentId of studentIds) {
            try {
                const result = await req.orgPool.query(
                    `INSERT INTO class_students (class_id, student_id)
                     VALUES ($1, $2)
                     ON CONFLICT (class_id, student_id) DO NOTHING
                     RETURNING *`,
                    [classId, studentId]
                );
                if (result.rowCount > 0) added.push(result.rows[0]);
            } catch (e) {
                // Skip invalid student IDs
                console.warn(`Skipping student ${studentId}:`, e.message);
            }
        }

        return res.status(201).json({
            message: `${added.length} student(s) added to class`,
            added,
        });
    } catch (err) {
        console.error("addStudentsToClass error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/classes/:classId/students/:studentId
 * Remove a student from a class.
 */
async function removeStudentFromClass(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId, studentId } = req.params;
        if (!UUID_REGEX.test(classId) || !UUID_REGEX.test(studentId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const result = await req.orgPool.query(
            `DELETE FROM class_students
             WHERE class_id = $1 AND student_id = $2
             RETURNING *`,
            [classId, studentId]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Student not found in class" });
        }

        return res.status(200).json({ message: "Student removed from class" });
    } catch (err) {
        console.error("removeStudentFromClass error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/classes/:classId/students
 * Bulk remove students from a class.
 * Body: { "studentIds": ["uuid1", "uuid2", ...] }
 */
async function bulkRemoveStudents(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        const { studentIds } = req.body;
        if (!Array.isArray(studentIds) || studentIds.length === 0) {
            return res.status(400).json({ message: "studentIds array is required" });
        }

        const placeholders = studentIds.map((_, i) => `$${i + 2}`).join(", ");
        const result = await req.orgPool.query(
            `DELETE FROM class_students
             WHERE class_id = $1 AND student_id IN (${placeholders})
             RETURNING student_id`,
            [classId, ...studentIds]
        );

        return res.status(200).json({
            message: `${result.rowCount} student(s) removed from class`,
            removed: result.rows.map((r) => r.student_id),
        });
    } catch (err) {
        console.error("bulkRemoveStudents error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ══════════════════════════════════════════════
//  CLASS ↔ ASSESSMENT ASSIGNMENT
// ══════════════════════════════════════════════

/**
 * POST /api/org/classes/:classId/students/bulk
 * Bulk add students to a class from a JSON array.
 * Body: { "students": [{ fullname, email, phone?, usn? }, ...] }
 */
async function bulkAddStudentsToClass(req, res) {
    if (!requireOrgPool(req, res)) return;

    const { classId } = req.params;
    const { students } = req.body;

    if (!UUID_REGEX.test(classId)) {
        return res.status(400).json({ message: "Invalid class ID" });
    }

    if (!Array.isArray(students) || students.length === 0) {
        return res.status(400).json({ message: "students array is required and must not be empty" });
    }

    try {
        // Verify class exists
        const classCheck = await req.orgPool.query(
            "SELECT id FROM classes WHERE id = $1", [classId]
        );
        if (classCheck.rowCount === 0) {
            return res.status(404).json({ message: "Class not found" });
        }

        const results = { total: students.length, success: 0, failed: 0, errors: [] };

        for (let i = 0; i < students.length; i++) {
            const s = students[i];
            const name = s.fullname || s.full_name;
            const phoneVal = s.phone || s.phone_number;
            const email = s.email?.toLowerCase().trim();
            const usn = s.usn?.toUpperCase().trim();

            if (!email) {
                results.errors.push({ index: i, usn: usn || "N/A", reasons: ["Missing email"] });
                results.failed++;
                continue;
            }

            try {
                // Resolve or create global user
                const normalizedEmail = email.toLowerCase().trim();
                let studentId;

                const existing = await globalPool.query(
                    "SELECT id FROM users WHERE email = $1", [normalizedEmail]
                );

                if (existing.rowCount > 0) {
                    studentId = existing.rows[0].id;
                    if (name) {
                        await globalPool.query(
                            "UPDATE users SET name = $1 WHERE id = $2",
                            [name.trim(), studentId]
                        );
                    }
                } else {
                    const newUser = await globalPool.query(
                        `INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id`,
                        [normalizedEmail, name?.trim() || null]
                    );
                    studentId = newUser.rows[0].id;
                }

                // Enroll in class
                await req.orgPool.query(
                    `INSERT INTO class_students (class_id, student_id)
                     VALUES ($1, $2)
                     ON CONFLICT (class_id, student_id) DO NOTHING`,
                    [classId, studentId]
                );

                // Also update org_student_profiles if available
                try {
                    await req.orgPool.query(
                        `INSERT INTO org_student_profiles (user_id, usn, phone)
                         VALUES ($1, $2, $3)
                         ON CONFLICT (user_id) DO UPDATE
                           SET usn = COALESCE($2, org_student_profiles.usn),
                               phone = COALESCE($3, org_student_profiles.phone)`,
                        [studentId, usn || null, phoneVal || null]
                    );
                } catch { /* skip if table doesn't exist or has different schema */ }

                results.success++;
            } catch (err) {
                console.error(`Bulk class enroll error (index ${i}):`, err.message);
                results.errors.push({ index: i, usn: usn || "N/A", reasons: [err.message] });
                results.failed++;
            }
        }

        return res.status(200).json({
            message: `Bulk enroll complete. ${results.success}/${results.total} students added.`,
            results,
        });
    } catch (err) {
        console.error("bulkAddStudentsToClass error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}


/**
 * POST /api/org/classes/:classId/assessments
 * Assign assessments to a class. All students in this class will see these assessments.
 * Body: { "assessmentIds": ["uuid1", "uuid2"] }
 */
async function assignAssessments(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        const { assessmentIds } = req.body;
        if (!Array.isArray(assessmentIds) || assessmentIds.length === 0) {
            return res.status(400).json({ message: "assessmentIds array is required" });
        }

        const assigned = [];
        for (const assessmentId of assessmentIds) {
            try {
                const result = await req.orgPool.query(
                    `INSERT INTO class_assessments (class_id, assessment_id)
                     VALUES ($1, $2)
                     ON CONFLICT (class_id, assessment_id) DO NOTHING
                     RETURNING *`,
                    [classId, assessmentId]
                );
                if (result.rowCount > 0) assigned.push(result.rows[0]);
            } catch (e) {
                console.warn(`Skipping assessment ${assessmentId}:`, e.message);
            }
        }

        return res.status(201).json({
            message: `${assigned.length} assessment(s) assigned to class`,
            assigned,
        });
    } catch (err) {
        console.error("assignAssessments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/classes/:classId/assessments
 * List assessments assigned to a class.
 */
async function getClassAssessments(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId } = req.params;
        if (!UUID_REGEX.test(classId)) {
            return res.status(400).json({ message: "Invalid class ID" });
        }

        const result = await req.orgPool.query(
            `SELECT a.id, a.title, a.description, a.status,
                    a.start_time, a.end_time, a.duration_minutes,
                    a.is_open_to_all, a.created_at,
                    s.display_name AS subject_name,
                    ca.assigned_at,
                    (SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS question_count
             FROM class_assessments ca
             JOIN assessments a ON a.id = ca.assessment_id
             LEFT JOIN subjects s ON s.id = a.subject_id
             WHERE ca.class_id = $1 AND a.is_active = true
             ORDER BY ca.assigned_at DESC`,
            [classId]
        );

        return res.status(200).json({ assessments: result.rows });
    } catch (err) {
        console.error("getClassAssessments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/classes/:classId/assessments/:assessmentId
 * Unassign an assessment from a class.
 */
async function unassignAssessment(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { classId, assessmentId } = req.params;
        if (!UUID_REGEX.test(classId) || !UUID_REGEX.test(assessmentId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const result = await req.orgPool.query(
            `DELETE FROM class_assessments
             WHERE class_id = $1 AND assessment_id = $2
             RETURNING *`,
            [classId, assessmentId]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Assessment not assigned to this class" });
        }

        return res.status(200).json({ message: "Assessment unassigned from class" });
    } catch (err) {
        console.error("unassignAssessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/assessments/:id/assign-classes
 * Assign an assessment to multiple classes at once.
 * Body: { "classIds": ["uuid1", "uuid2"] }
 * (This is the reverse direction — from assessment side)
 */
async function assignAssessmentToClasses(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { classIds } = req.body;
        if (!Array.isArray(classIds) || classIds.length === 0) {
            return res.status(400).json({ message: "classIds array is required" });
        }

        let totalInvited = 0;
        const assigned = [];
        for (const classId of classIds) {
            try {
                const result = await req.orgPool.query(
                    `INSERT INTO class_assessments (class_id, assessment_id)
                     VALUES ($1, $2)
                     ON CONFLICT (class_id, assessment_id) DO NOTHING
                     RETURNING *`,
                    [classId, id]
                );
                if (result.rowCount > 0) assigned.push(result.rows[0]);

                // ── Auto-invite all students in this class into assessment_invitees ──
                // Mirrors the logic in createAssessment's class_ids handling.
                // ON CONFLICT DO NOTHING keeps this idempotent (safe to call multiple times).
                const students = await req.orgPool.query(
                    `SELECT student_id FROM class_students WHERE class_id = $1`,
                    [classId]
                );
                for (const s of students.rows) {
                    try {
                        await req.orgPool.query(
                            `INSERT INTO assessment_invitees (assessment_id, user_id, status)
                             VALUES ($1, $2, 'invited')
                             ON CONFLICT (assessment_id, user_id) DO NOTHING`,
                            [id, s.student_id]
                        );
                        totalInvited++;
                    } catch (invErr) {
                        console.warn(`Could not invite student ${s.student_id}:`, invErr.message);
                    }
                }
            } catch (e) {
                console.warn(`Skipping class ${classId}:`, e.message);
            }
        }

        // ── Sync dept_id for super_admin assessments ────────────
        await syncAssessmentDept(req.orgPool, id);

        return res.status(201).json({
            message: `Assessment assigned to ${assigned.length} class(es), ${totalInvited} student(s) invited`,
            assigned,
            invitedCount: totalInvited,
        });
    } catch (err) {
        console.error("assignAssessmentToClasses error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}


/**
 * GET /api/org/assessments/:id/classes
 * List classes that have this assessment assigned.
 */
async function getAssessmentClasses(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const result = await req.orgPool.query(
            `SELECT c.id, c.dept_code, c.semester, c.section,
                    d.name AS department_name, ca.assigned_at,
                    COUNT(cs.student_id) AS total_students
             FROM class_assessments ca
             JOIN classes c ON c.id = ca.class_id
             LEFT JOIN departments d ON d.code = c.dept_code
             LEFT JOIN class_students cs ON cs.class_id = c.id
             WHERE ca.assessment_id = $1
             GROUP BY c.id, c.dept_code, c.semester, c.section, d.name, ca.assigned_at
             ORDER BY ca.assigned_at DESC`,
            [id]
        );

        return res.status(200).json({ classes: result.rows });
    } catch (err) {
        console.error("getAssessmentClasses error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/assessments/:id/classes
 * Unassign specific class(es) from an assessment.
 * Body: { "classIds": ["uuid1", "uuid2"] }
 */
async function unassignAssessmentClasses(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { classIds } = req.body;
        if (!Array.isArray(classIds) || classIds.length === 0) {
            return res.status(400).json({ message: "classIds array is required" });
        }

        const placeholders = classIds.map((_, i) => `$${i + 2}`).join(", ");
        const result = await req.orgPool.query(
            `DELETE FROM class_assessments
             WHERE assessment_id = $1 AND class_id IN (${placeholders})
             RETURNING class_id`,
            [id, ...classIds]
        );

        return res.status(200).json({
            message: `${result.rowCount} class(es) unassigned from assessment`,
            removedClassIds: result.rows.map((r) => r.class_id),
        });
    } catch (err) {
        console.error("unassignAssessmentClasses error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/assessments/:id/assign-classes
 * Replace ALL class assignments for an assessment with a new list.
 * Body: { "classIds": ["uuid-new-1", "uuid-new-2"] }
 */
async function reassignAssessmentClasses(req, res) {
    if (!requireOrgPool(req, res)) return;

    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { classIds } = req.body;
        if (!Array.isArray(classIds)) {
            return res.status(400).json({ message: "classIds array is required" });
        }

        // Remove all existing class assignments
        await req.orgPool.query(
            `DELETE FROM class_assessments WHERE assessment_id = $1`,
            [id]
        );

        // Insert new assignments
        const assigned = [];
        for (const classId of classIds) {
            try {
                const result = await req.orgPool.query(
                    `INSERT INTO class_assessments (class_id, assessment_id)
                     VALUES ($1, $2)
                     ON CONFLICT (class_id, assessment_id) DO NOTHING
                     RETURNING *`,
                    [classId, id]
                );
                if (result.rowCount > 0) assigned.push(result.rows[0]);
            } catch (e) {
                console.warn(`Skipping class ${classId}:`, e.message);
            }
        }

        // ── Sync dept_id for super_admin assessments ────────────
        await syncAssessmentDept(req.orgPool, id);

        return res.status(200).json({
            message: `Assessment reassigned to ${assigned.length} class(es)`,
            assigned,
        });
    } catch (err) {
        console.error("reassignAssessmentClasses error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    getClasses,
    createClass,
    getClassById,
    updateClass,
    deleteClass,
    getClassStudents,
    addStudentsToClass,
    bulkAddStudentsToClass,
    removeStudentFromClass,
    bulkRemoveStudents,
    assignAssessments,
    getClassAssessments,
    unassignAssessment,
    assignAssessmentToClasses,
    getAssessmentClasses,
    unassignAssessmentClasses,
    reassignAssessmentClasses,
};
