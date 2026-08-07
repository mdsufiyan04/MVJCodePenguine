/**
 * student.controller.js
 *
 * Org-scoped student CRUD + bulk upload + promote.
 * All operations use req.orgPool (org-specific DB) + globalPool for users/memberships.
 *
 * Routes (mounted at /api/org/students):
 *   POST   /                    → add individual student
 *   GET    /                    → list students (with filters)
 *   GET    /:id                 → get single student
 *   PUT    /:id                 → update student
 *   DELETE /:id                 → soft delete (status=inactive)
 *   POST   /promote             → promote students by semester
 *   POST   /bulk-upload         → CSV bulk upload
 *   GET    /bulk-upload/sample  → download sample CSV
 */

const globalPool = require("../config/db");
const { isEmailDomainAllowed, domainErrorMessage } = require("../utils/domainHelper");

// ── Simple CSV Parser (no npm dependency) ────
function parseCSV(buffer) {
    const text = buffer.toString("utf8").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = text.split("\n").filter((l) => l.trim() !== "");

    if (lines.length < 2) return { headers: [], rows: [] };

    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const rows = [];

    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",").map((v) => v.trim());
        const row = {};
        headers.forEach((h, idx) => {
            row[h] = values[idx] || "";
        });
        row._line = i + 1;
        rows.push(row);
    }

    return { headers, rows };
}

// ──────────────────────────────────────────────
// POST /api/org/students
// Add individual student
// ──────────────────────────────────────────────
async function addStudent(req, res) {
    let { name, full_name, email, usn, dept_code, department_code, semester, section, phone, phone_number } = req.body;

    // Normalize: always use full_name internally (matches CSV header)
    full_name = full_name || name;
    dept_code = dept_code || department_code;
    phone = phone || phone_number;

    if (!full_name || !email || !usn) {
        return res.status(400).json({ message: "full_name (or name), email, and usn are required" });
    }

    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned" });
    }

    const orgId = req.orgId;
    const org = req.org;

    // Validate email domain
    if (org.restrict_domain && org.allowed_domains?.length > 0) {
        if (!isEmailDomainAllowed(email, org.allowed_domains)) {
            return res.status(400).json({
                message: `Email domain not allowed. ${domainErrorMessage(org.allowed_domains)}`,
            });
        }
    }

    // Validate department if provided (resolve dept_code → department_id)
    let department_id = null;
    if (dept_code) {
        const deptCheck = await req.orgPool.query(
            "SELECT id FROM departments WHERE code = $1", [dept_code.toUpperCase()]
        );
        if (deptCheck.rowCount === 0) {
            return res.status(400).json({ message: `Invalid department code '${dept_code}'` });
        }
        department_id = deptCheck.rows[0].id;
    }

    const globalClient = await globalPool.connect();
    const orgClient = await req.orgPool.connect();

    try {
        await globalClient.query("BEGIN");
        await orgClient.query("BEGIN");

        // ── Step 1: Resolve global user (create only if truly new) ──
        let userId;
        const normalizedEmail = email.toLowerCase().trim();
        const existingUser = await globalClient.query(
            "SELECT id FROM users WHERE email = $1", [normalizedEmail]
        );
        if (existingUser.rowCount > 0) {
            userId = existingUser.rows[0].id;
            // Update name in case it changed
            if (full_name) {
                await globalClient.query(
                    "UPDATE users SET name = $1 WHERE id = $2",
                    [full_name.trim(), userId]
                );
            }
        } else {
            const newUser = await globalClient.query(
                `INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id`,
                [normalizedEmail, full_name.trim()]
            );
            userId = newUser.rows[0].id;
        }

        // ── Step 2: Ensure org membership is active ──
        await globalClient.query(
            `INSERT INTO organization_members (user_id, organization_id, role)
             VALUES ($1, $2, 'student')
             ON CONFLICT (user_id, organization_id) DO UPDATE SET role = 'student', is_active = true`,
            [userId, orgId]
        );

        // ── Step 3: Check for conflicting USN (another user already owns this USN) ──
        const normalizedUsn = usn.toUpperCase().trim();
        const usnConflict = await orgClient.query(
            "SELECT user_id FROM org_student_profiles WHERE usn = $1 AND user_id != $2",
            [normalizedUsn, userId]
        );
        if (usnConflict.rowCount > 0) {
            await globalClient.query("ROLLBACK");
            await orgClient.query("ROLLBACK");
            return res.status(409).json({ message: "USN already exists and is tied to a different account" });
        }

        // ── Step 4: Upsert org student profile (restore if deleted) ──
        await orgClient.query(
            `INSERT INTO org_student_profiles (user_id, usn, full_name, branch, department_id, semester, section, phone, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
             ON CONFLICT (user_id) DO UPDATE 
               SET usn = $2, full_name = $3, branch = $4, department_id = $5, 
                   semester = $6, section = $7, phone = $8,
                   status = 'active', updated_at = now()`,
            [userId, normalizedUsn, full_name?.trim() || null, dept_code?.toUpperCase() || null, department_id, semester || null, section?.toUpperCase() || null, phone || null]
        );

        // ── Step 5: Associate with a class if full details are provided ──
        if (dept_code && semester && section) {
            const className = `${dept_code.toUpperCase()} ${semester}${section.toUpperCase()}`;
            
            // Check if class exists, if not create it
            const existingClass = await orgClient.query(
                "SELECT id FROM classes WHERE dept_code = $1 AND semester = $2 AND section = $3",
                [dept_code.toUpperCase(), semester, section.toUpperCase()]
            );
            
            let classId;
            if (existingClass.rowCount > 0) {
                classId = existingClass.rows[0].id;
            } else {
                const newClass = await orgClient.query(
                    `INSERT INTO classes (name, dept_code, semester, section, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
                    [className, dept_code.toUpperCase(), semester, section.toUpperCase(), req.user?.uid || userId] // Fallback if admin UID isn't available
                );
                classId = newClass.rows[0].id;
            }

            // Enroll student
            await orgClient.query(
                `INSERT INTO class_students (class_id, student_id) VALUES ($1, $2)
                 ON CONFLICT (class_id, student_id) DO NOTHING`,
                [classId, userId]
            );
        }

        await globalClient.query("COMMIT");
        await orgClient.query("COMMIT");

        return res.status(201).json({ message: "Student added successfully", userId });
    } catch (err) {
        await globalClient.query("ROLLBACK").catch(() => {});
        await orgClient.query("ROLLBACK").catch(() => {});
        console.error("addStudent error:", err.message);
        return res.status(500).json({ message: err.message || "Internal server error" });
    } finally {
        globalClient.release();
        orgClient.release();
    }
}

// ──────────────────────────────────────────────
// GET /api/org/students
// List students with optional filters
// ──────────────────────────────────────────────
async function listStudents(req, res) {
    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned" });
    }

    const { department_id, semester, section, status, search, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    try {
        let whereClause = "WHERE 1=1";
        const params = [];
        let paramIdx = 1;

        if (department_id) {
            whereClause += ` AND sp.department_id = $${paramIdx++}`;
            params.push(department_id);
        }
        if (semester) {
            whereClause += ` AND sp.semester = $${paramIdx++}`;
            params.push(parseInt(semester));
        }
        if (section) {
            whereClause += ` AND sp.section = $${paramIdx++}`;
            params.push(section.toUpperCase());
        }
        if (status) {
            whereClause += ` AND sp.status = $${paramIdx++}`;
            params.push(status);
        } else {
            whereClause += ` AND sp.status = 'active'`;
        }
        if (search) {
            whereClause += ` AND (sp.usn ILIKE $${paramIdx} OR u_placeholder ILIKE $${paramIdx})`;
            params.push(`%${search}%`);
            paramIdx++;
        }

        // Count total (without search on global user fields for simplicity)
        const countParams = search ? params.slice(0, -1) : [...params];
        const countWhere = search
            ? whereClause.replace(/ AND \(sp\.usn ILIKE.*$/, "")
            : whereClause;

        const countResult = await req.orgPool.query(
            `SELECT COUNT(*) AS total
             FROM org_student_profiles sp
             LEFT JOIN departments d ON d.id = sp.department_id
             ${countWhere}`,
            countParams
        );

        // Fetch profiles
        const profileParams = search ? params.slice(0, -1) : [...params];
        const profileWhere = search
            ? whereClause.replace(/ AND \(sp\.usn ILIKE.*$/, "")
            : whereClause;

        const profileResult = await req.orgPool.query(
            `SELECT sp.user_id, sp.usn, sp.full_name, sp.branch, sp.semester, sp.section, sp.phone,
                    sp.status, sp.department_id, sp.created_at,
                    d.name AS department_name, d.code AS department_code
             FROM org_student_profiles sp
             LEFT JOIN departments d ON d.id = sp.department_id
             ${profileWhere}
             ORDER BY sp.usn ASC
             LIMIT $${countParams.length + 1} OFFSET $${countParams.length + 2}`,
            [...profileParams, parseInt(limit), offset]
        );

        // Fetch user info from global DB
        const userIds = profileResult.rows.map(r => r.user_id);
        let usersMap = {};
        if (userIds.length > 0) {
            const usersResult = await globalPool.query(
                `SELECT id, name, email, avatar_url FROM users WHERE id = ANY($1)`,
                [userIds]
            );
            for (const u of usersResult.rows) {
                usersMap[u.id] = u;
            }
        }

        // Filter by search on global user name/email if needed
        let students = profileResult.rows.map(sp => ({
            userId: sp.user_id,
            full_name: sp.full_name || usersMap[sp.user_id]?.name || null,
            email: usersMap[sp.user_id]?.email || null,
            avatarUrl: usersMap[sp.user_id]?.avatar_url || null,
            usn: sp.usn,
            departmentId: sp.department_id,
            departmentName: sp.department_name,
            departmentCode: sp.department_code,
            semester: sp.semester,
            section: sp.section,
            phone_number: sp.phone,
            status: sp.status,
            createdAt: sp.created_at,
        }));

        // If there's a search term, also filter by user name/email
        if (search) {
            const searchLower = search.toLowerCase();
            students = students.filter(s =>
                s.usn?.toLowerCase().includes(searchLower) ||
                s.full_name?.toLowerCase().includes(searchLower) ||
                s.email?.toLowerCase().includes(searchLower)
            );
        }

        return res.status(200).json({
            students,
            pagination: {
                total: parseInt(countResult.rows[0].total),
                page: parseInt(page),
                limit: parseInt(limit),
                totalPages: Math.ceil(parseInt(countResult.rows[0].total) / parseInt(limit)),
            },
        });
    } catch (err) {
        console.error("listStudents error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/org/students/:id
// ──────────────────────────────────────────────
async function getStudent(req, res) {
    const { id } = req.params;

    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned" });
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
        return res.status(400).json({ message: "Invalid student ID format. Expected UUID." });
    }

    try {
        const result = await req.orgPool.query(
            `SELECT sp.*, d.name AS department_name, d.code AS department_code
             FROM org_student_profiles sp
             LEFT JOIN departments d ON d.id = sp.department_id
             WHERE sp.user_id = $1`,
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Student not found" });
        }

        const sp = result.rows[0];

        const userResult = await globalPool.query(
            "SELECT id, name, email, avatar_url FROM users WHERE id = $1",
            [id]
        );
        const user = userResult.rows[0] || {};

        return res.status(200).json({
            student: {
                userId: sp.user_id,
                full_name: sp.full_name || user.name,
                email: user.email,
                avatarUrl: user.avatar_url,
                usn: sp.usn,
                departmentId: sp.department_id,
                departmentName: sp.department_name,
                departmentCode: sp.department_code,
                semester: sp.semester,
                section: sp.section,
                phone_number: sp.phone,
                status: sp.status,
                createdAt: sp.created_at,
                updatedAt: sp.updated_at,
            },
        });
    } catch (err) {
        console.error("getStudent error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PUT /api/org/students/:id
// ──────────────────────────────────────────────
async function updateStudent(req, res) {
    const { id } = req.params;
    let { name, full_name, usn, dept_code, department_code, semester, section, phone, phone_number } = req.body;

    // Normalize: always use full_name internally (matches CSV header)
    full_name = full_name || name;
    dept_code = dept_code || department_code;
    phone = phone || phone_number;

    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned" });
    }

    // Resolve dept_code → department_id if provided
    let department_id = undefined;
    if (dept_code) {
        const deptCheck = await req.orgPool.query(
            "SELECT id FROM departments WHERE code = $1", [dept_code.toUpperCase()]
        );
        if (deptCheck.rowCount === 0) {
            return res.status(400).json({ message: `Invalid department code '${dept_code}'` });
        }
        department_id = deptCheck.rows[0].id;
    }

    try {
        if (full_name) {
            await globalPool.query("UPDATE users SET name = $1 WHERE id = $2", [full_name.trim(), id]);
        }
        
        const result = await req.orgPool.query(
            `UPDATE org_student_profiles SET
                usn = COALESCE($1, usn),
                full_name = COALESCE($2, full_name),
                department_id = COALESCE($3, department_id),
                semester = COALESCE($4, semester),
                section = COALESCE($5, section),
                phone = COALESCE($6, phone),
                updated_at = now()
             WHERE user_id = $7
             RETURNING *`,
            [
                usn?.toUpperCase() || null,
                full_name?.trim() || null,
                department_id || null,
                semester ? parseInt(semester) : null,
                section?.toUpperCase() || null,
                phone || null,
                id,
            ]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Student not found" });
        }

        return res.status(200).json({ message: "Student updated", student: result.rows[0] });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: "USN already exists" });
        }
        console.error("updateStudent error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// DELETE /api/org/students/:id (soft delete)
// ──────────────────────────────────────────────
async function deleteStudent(req, res) {
    const { id } = req.params;

    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned" });
    }

    try {
        const result = await req.orgPool.query(
            `UPDATE org_student_profiles SET status = 'inactive', updated_at = now()
             WHERE user_id = $1 AND status = 'active'
             RETURNING user_id`,
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Student not found or already inactive" });
        }

        await globalPool.query(
            `UPDATE organization_members SET is_active = false
             WHERE user_id = $1 AND organization_id = $2`,
            [id, req.orgId]
        );

        return res.status(200).json({ message: "Student deactivated" });
    } catch (err) {
        console.error("deleteStudent error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/org/students/promote
// ──────────────────────────────────────────────
async function promoteStudents(req, res) {
    const { from_semester, to_semester, department_id } = req.body;

    if (!from_semester || !to_semester) {
        return res.status(400).json({ message: "from_semester and to_semester are required" });
    }

    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned" });
    }

    try {
        let query = `UPDATE org_student_profiles SET semester = $1, updated_at = now()
                      WHERE semester = $2 AND status = 'active'`;
        const params = [parseInt(to_semester), parseInt(from_semester)];

        if (department_id) {
            query += ` AND department_id = $3`;
            params.push(department_id);
        }

        query += ` RETURNING user_id`;

        const result = await req.orgPool.query(query, params);

        return res.status(200).json({
            message: `${result.rowCount} student(s) promoted from semester ${from_semester} to ${to_semester}`,
            count: result.rowCount,
        });
    } catch (err) {
        console.error("promoteStudents error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/org/students/bulk-upload
// ──────────────────────────────────────────────
async function bulkUploadStudents(req, res) {
    if (!req.file) {
        return res.status(400).json({ message: "CSV file is required. Upload with field name 'file'." });
    }

    if (!req.orgPool) {
        return res.status(400).json({ message: "Organization database not provisioned." });
    }

    const orgId = req.orgId;
    const org = req.org;

    const { headers, rows } = parseCSV(req.file.buffer);

    // Accept both old and new header names
    const hasName = headers.includes("full_name") || headers.includes("fullname");
    const hasPhone = headers.includes("phone_number") || headers.includes("phone");
    const requiredHeaders = ["usn", "email", "department_code", "semester", "section"];
    const missingHeaders = requiredHeaders.filter((h) => !headers.includes(h));
    if (!hasName) missingHeaders.push("fullname (or full_name)");
    if (!hasPhone) missingHeaders.push("phone (or phone_number)");
    if (missingHeaders.length > 0) {
        return res.status(400).json({
            message: `Missing CSV columns: ${missingHeaders.join(", ")}`,
            expected: ["usn", "fullname", "email", "phone", "department_code", "semester", "section"],
        });
    }

    if (rows.length === 0) {
        return res.status(400).json({ message: "CSV file contains no data rows" });
    }

    // Load valid departments from org DB
    const deptResult = await req.orgPool.query("SELECT id, code FROM departments");
    const deptMap = new Map();
    for (const d of deptResult.rows) {
        deptMap.set(d.code.toUpperCase(), d.id);
    }

    const results = {
        total: rows.length,
        success: 0,
        failed: 0,
        errors: [],
        classesCreated: [],
    };

    // Pre-check duplicates within CSV
    const csvUSNs = new Map();
    const csvEmails = new Map();

    for (const row of rows) {
        const usn = (row.usn || "").toUpperCase();
        const email = (row.email || "").toLowerCase();

        if (usn && csvUSNs.has(usn)) {
            results.errors.push({
                line: row._line, usn, email,
                reasons: [`Duplicate USN in CSV (first seen on line ${csvUSNs.get(usn)})`],
            });
            results.failed++;
            row._skip = true;
        } else if (usn) {
            csvUSNs.set(usn, row._line);
        }

        if (email && csvEmails.has(email)) {
            if (!row._skip) {
                results.errors.push({
                    line: row._line, usn, email,
                    reasons: [`Duplicate email in CSV (first seen on line ${csvEmails.get(email)})`],
                });
                results.failed++;
                row._skip = true;
            }
        } else if (email) {
            csvEmails.set(email, row._line);
        }
    }

    const classCache = new Map();

    for (const row of rows) {
        if (row._skip) continue;

        const usn = row.usn.toUpperCase();
        const email = row.email.toLowerCase();
        const deptCode = (row.department_code || "").toUpperCase();
        const semester = parseInt(row.semester, 10);
        const section = (row.section || "").toUpperCase();
        const fullName = (row.fullname || row.full_name || "").trim();
        const phone = (row.phone || row.phone_number || "").trim();

        // Validate
        const errors = [];
        if (!usn) errors.push("Missing USN");
        if (!fullName) errors.push("Missing full_name");
        if (!email) errors.push("Missing email");
        if (!deptCode) errors.push("Missing department_code");
        if (isNaN(semester) || semester < 1 || semester > 8) errors.push("Invalid semester (1-8)");
        if (!/^[A-Za-z]$/.test(row.section)) errors.push("Invalid section (single letter A-Z)");

        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errors.push(`Invalid email format: ${email}`);
        }

        if (org.restrict_domain && org.allowed_domains?.length > 0) {
            if (!isEmailDomainAllowed(email, org.allowed_domains)) {
                errors.push(`Email domain not allowed: ${email}`);
            }
        }

        if (deptCode && !deptMap.has(deptCode)) {
            errors.push(`Unknown department code: ${deptCode}. Valid: ${[...deptMap.keys()].join(", ")}`);
        }

        if (errors.length > 0) {
            results.errors.push({ line: row._line, usn, email, reasons: errors });
            results.failed++;
            continue;
        }

        const departmentId = deptMap.get(deptCode);
        const globalClient = await globalPool.connect();
        const orgClient = await req.orgPool.connect();

        try {
            await globalClient.query("BEGIN");
            await orgClient.query("BEGIN");

            // ── Step 1: Resolve global user (create only if truly new) ──
            let userId;
            const existingUser = await globalClient.query(
                "SELECT id FROM users WHERE email = $1", [email]
            );
            if (existingUser.rowCount > 0) {
                userId = existingUser.rows[0].id;
                // Update name in case it changed
                await globalClient.query(
                    "UPDATE users SET name = $1 WHERE id = $2",
                    [fullName, userId]
                );
            } else {
                const newUser = await globalClient.query(
                    `INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id`,
                    [email, fullName]
                );
                userId = newUser.rows[0].id;
            }

            // ── Step 2: Ensure org membership is active ──
            await globalClient.query(
                `INSERT INTO organization_members (user_id, organization_id, role)
                 VALUES ($1, $2, 'student')
                 ON CONFLICT (user_id, organization_id) DO UPDATE SET role = 'student', is_active = true`,
                [userId, orgId]
            );

            // ── Step 3: Check for conflicting USN (another user already owns this USN) ──
            const usnConflict = await orgClient.query(
                "SELECT user_id FROM org_student_profiles WHERE usn = $1 AND user_id != $2",
                [usn, userId]
            );
            if (usnConflict.rowCount > 0) {
                results.errors.push({
                    line: row._line, usn, email,
                    reasons: [`USN ${usn} is already assigned to a different student`],
                });
                results.failed++;
                await globalClient.query("ROLLBACK");
                await orgClient.query("ROLLBACK");
                continue;
            }

            // ── Step 4: Upsert org student profile (restore if deleted) ──
            await orgClient.query(
                `INSERT INTO org_student_profiles (user_id, usn, full_name, branch, department_id, semester, section, phone, status)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
                 ON CONFLICT (user_id) DO UPDATE
                   SET usn = $2, full_name = $3, branch = $4, department_id = $5,
                       semester = $6, section = $7, phone = $8,
                       status = 'active', updated_at = now()`,
                [userId, usn, fullName, deptCode, departmentId, semester, section, phone]
            );

            // ── Step 5: Resolve or create the class ──
            const cacheKey = `${deptCode}|${semester}|${section}`;
            let classId;
            if (classCache.has(cacheKey)) {
                classId = classCache.get(cacheKey);
            } else {
                const existingClass = await orgClient.query(
                    "SELECT id FROM classes WHERE dept_code = $1 AND semester = $2 AND section = $3",
                    [deptCode, semester, section]
                );
                if (existingClass.rowCount > 0) {
                    classId = existingClass.rows[0].id;
                } else {
                    const className = `${deptCode} ${semester}${section}`;
                    const newClass = await orgClient.query(
                        `INSERT INTO classes (name, dept_code, semester, section, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
                        [className, deptCode, semester, section, req.user.uid]
                    );
                    classId = newClass.rows[0].id;
                    results.classesCreated.push({ deptCode, semester, section });
                }
                classCache.set(cacheKey, classId);
            }

            // ── Step 6: Add to class (idempotent — skip if already enrolled) ──
            await orgClient.query(
                `INSERT INTO class_students (class_id, student_id) VALUES ($1, $2)
                 ON CONFLICT (class_id, student_id) DO NOTHING`,
                [classId, userId]
            );

            await globalClient.query("COMMIT");
            await orgClient.query("COMMIT");
            results.success++;
        } catch (err) {
            await globalClient.query("ROLLBACK").catch(() => {});
            await orgClient.query("ROLLBACK").catch(() => {});
            console.error(`Bulk upload error (line ${row._line}):`, err.message);
            results.errors.push({ line: row._line, usn, email, reasons: [err.message] });
            results.failed++;
        } finally {
            globalClient.release();
            orgClient.release();
        }
    }

    return res.status(200).json({
        message: `Bulk upload complete. ${results.success}/${results.total} students added successfully.`,
        results,
    });
}

// ──────────────────────────────────────────────
// GET /api/org/students/bulk-upload/sample
// ──────────────────────────────────────────────
function downloadSampleCSV(req, res) {
    const csvContent = "usn,fullname,email,phone,department_code,semester,section\n";

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=student_bulk_upload_sample.csv");
    return res.send(csvContent);
}

// ──────────────────────────────────────────────
// PATCH /api/org/students/:id/substitute-admin
// Toggle is_substitute_admin for a faculty member.
// Admin: can only toggle faculty in their own dept.
// Super_admin: can toggle anyone.
// ──────────────────────────────────────────────
async function toggleSubstituteAdmin(req, res) {
    const { id } = req.params;
    const { is_substitute_admin } = req.body;

    if (typeof is_substitute_admin !== "boolean") {
        return res.status(400).json({ message: "is_substitute_admin must be a boolean" });
    }

    try {
        // Verify target is a faculty member in this org
        const memberResult = await globalPool.query(
            `SELECT role, department, is_substitute_admin
             FROM organization_members
             WHERE user_id = $1 AND organization_id = $2`,
            [id, req.orgId]
        );

        if (memberResult.rowCount === 0) {
            return res.status(404).json({ message: "Member not found in this organization" });
        }

        const member = memberResult.rows[0];

        if (member.role !== "faculty") {
            return res.status(400).json({ message: "Substitute admin can only be toggled for faculty members" });
        }

        // Admin can only toggle faculty in their own dept
        if (req.role === "admin" && req.deptId && member.department !== req.deptId) {
            return res.status(403).json({ message: "You can only manage faculty in your own department" });
        }

        await globalPool.query(
            `UPDATE organization_members
             SET is_substitute_admin = $1
             WHERE user_id = $2 AND organization_id = $3`,
            [is_substitute_admin, id, req.orgId]
        );

        const userResult = await globalPool.query(
            "SELECT id, name, email FROM users WHERE id = $1",
            [id]
        );

        return res.status(200).json({
            message: `Substitute admin ${is_substitute_admin ? "granted" : "revoked"} for ${userResult.rows[0]?.name || id}`,
            member: {
                userId: id,
                name: userResult.rows[0]?.name,
                is_substitute_admin,
            },
        });
    } catch (err) {
        console.error("toggleSubstituteAdmin error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}
module.exports = {
    addStudent,
    listStudents,
    getStudent,
    updateStudent,
    deleteStudent,
    promoteStudents,
    bulkUploadStudents,
    downloadSampleCSV,
    toggleSubstituteAdmin,
};
