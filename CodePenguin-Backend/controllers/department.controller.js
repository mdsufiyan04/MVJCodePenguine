/**
 * department.controller.js
 *
 * CRUD for org-level departments.
 * All operations use req.orgPool (org-specific DB).
 *
 * Routes (mounted at /api/org/departments):
 *   POST   /                → create
 *   GET    /                → list all
 *   GET    /:id             → get by ID
 *   PUT    /:id             → update
 *   DELETE /:id             → delete (blocked if students exist)
 */

// ──────────────────────────────────────────────
// POST /api/org/departments
// ──────────────────────────────────────────────
async function createDepartment(req, res) {
    const { name, code } = req.body;

    if (!name || !code) {
        return res.status(400).json({ message: "name and code are required" });
    }

    try {
        const result = await req.orgPool.query(
            `INSERT INTO departments (name, code)
             VALUES ($1, $2)
             RETURNING *`,
            [name.trim(), code.trim().toUpperCase()]
        );
        return res.status(201).json({ message: "Department created", department: result.rows[0] });
    } catch (err) {
        if (err.code === "23505") {
            if (err.constraint === "uq_departments_name" || err.detail?.includes("name")) {
                return res.status(409).json({ message: `Department with name '${name}' already exists` });
            }
            return res.status(409).json({ message: `Department with code '${code}' already exists` });
        }
        console.error("createDepartment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/org/departments
// ──────────────────────────────────────────────
async function getDepartments(req, res) {
    try {
        const result = await req.orgPool.query(
            `SELECT d.*,
                    (SELECT COUNT(*) FROM org_student_profiles sp
                     WHERE sp.department_id = d.id AND sp.status = 'active') AS student_count
             FROM departments d
             ORDER BY d.code ASC`
        );
        return res.status(200).json({ departments: result.rows });
    } catch (err) {
        console.error("getDepartments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/org/departments/:id
// ──────────────────────────────────────────────
async function getDepartmentById(req, res) {
    const { id } = req.params;
    try {
        const result = await req.orgPool.query(
            `SELECT d.*,
                    (SELECT COUNT(*) FROM org_student_profiles sp
                     WHERE sp.department_id = d.id AND sp.status = 'active') AS student_count
             FROM departments d
             WHERE d.id = $1`,
            [id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Department not found" });
        }
        return res.status(200).json({ department: result.rows[0] });
    } catch (err) {
        console.error("getDepartmentById error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PUT /api/org/departments/:id
// ──────────────────────────────────────────────
async function updateDepartment(req, res) {
    const { id } = req.params;
    const { name, code } = req.body;

    if (!name && !code) {
        return res.status(400).json({ message: "At least one of name or code is required" });
    }

    try {
        const result = await req.orgPool.query(
            `UPDATE departments
             SET name = COALESCE($1, name),
                 code = COALESCE($2, code),
                 updated_at = now()
             WHERE id = $3
             RETURNING *`,
            [name?.trim() || null, code?.trim().toUpperCase() || null, id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Department not found" });
        }

        return res.status(200).json({ message: "Department updated", department: result.rows[0] });
    } catch (err) {
        if (err.code === "23505") {
            if (err.constraint === "uq_departments_name" || err.detail?.includes("name")) {
                return res.status(409).json({ message: `Department with that name already exists` });
            }
            return res.status(409).json({ message: `Department with that code already exists` });
        }
        console.error("updateDepartment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// DELETE /api/org/departments/:id
// ──────────────────────────────────────────────
async function deleteDepartment(req, res) {
    const { id } = req.params;

    try {
        // Check if students are assigned to this department
        const studentCheck = await req.orgPool.query(
            `SELECT COUNT(*) AS count FROM org_student_profiles
             WHERE department_id = $1 AND status = 'active'`,
            [id]
        );

        if (parseInt(studentCheck.rows[0].count) > 0) {
            return res.status(409).json({
                message: `Cannot delete department — ${studentCheck.rows[0].count} active student(s) assigned to it. Reassign or deactivate them first.`,
            });
        }

        const result = await req.orgPool.query(
            `DELETE FROM departments WHERE id = $1 RETURNING id, name, code`,
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Department not found" });
        }

        return res.status(200).json({ message: "Department deleted", department: result.rows[0] });
    } catch (err) {
        console.error("deleteDepartment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createDepartment,
    getDepartments,
    getDepartmentById,
    updateDepartment,
    deleteDepartment,
};
