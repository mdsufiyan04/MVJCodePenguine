/**
 * subject.service.js
 *
 * CRUD operations for the org-scoped subjects table.
 * All functions receive the org pool as the first argument.
 */

// ── Create ────────────────────────────────────
async function createSubject(pool, data) {
    const { name, display_name, description, created_by } = data;

    const result = await pool.query(
        `INSERT INTO subjects (name, display_name, description, created_by)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [name.toUpperCase().replace(/\s+/g, "_"), display_name, description || null, created_by]
    );
    return result.rows[0];
}

// ── List ──────────────────────────────────────
async function getSubjects(pool, filters = {}) {
    const { search, page = 1, limit = 50, includeInactive = false } = filters;

    const safeLimit = Math.min(Math.max(parseInt(limit) || 50, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const conditions = [];
    const params = [];
    let idx = 1;

    if (!includeInactive) {
        conditions.push(`is_active = true`);
    }

    if (search) {
        conditions.push(`(name ILIKE $${idx} OR display_name ILIKE $${idx})`);
        params.push(`%${search}%`);
        idx++;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
        `SELECT COUNT(*) FROM subjects ${where}`,
        params
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
        `SELECT * FROM subjects ${where}
         ORDER BY display_name
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, safeLimit, offset]
    );

    return {
        data: result.rows,
        total,
        page: safePage,
        limit: safeLimit,
    };
}

// ── Get By ID ─────────────────────────────────
async function getSubjectById(pool, id) {
    const result = await pool.query(
        `SELECT * FROM subjects WHERE id = $1`,
        [id]
    );
    return result.rows[0] || null;
}

// ── Update ────────────────────────────────────
async function updateSubject(pool, id, data) {
    const setClauses = [];
    const params = [];
    let idx = 1;

    if (data.display_name !== undefined) {
        setClauses.push(`display_name = $${idx++}`);
        params.push(data.display_name);
    }
    if (data.description !== undefined) {
        setClauses.push(`description = $${idx++}`);
        params.push(data.description);
    }
    if (data.name !== undefined) {
        setClauses.push(`name = $${idx++}`);
        params.push(data.name.toUpperCase().replace(/\s+/g, "_"));
    }

    if (setClauses.length === 0) return null;

    params.push(id);
    const result = await pool.query(
        `UPDATE subjects SET ${setClauses.join(", ")}
         WHERE id = $${idx}
         RETURNING *`,
        params
    );
    return result.rows[0] || null;
}

// ── Deactivate ────────────────────────────────
async function deactivateSubject(pool, id) {
    const result = await pool.query(
        `UPDATE subjects SET is_active = false WHERE id = $1 RETURNING *`,
        [id]
    );
    return result.rows[0] || null;
}

module.exports = {
    createSubject,
    getSubjects,
    getSubjectById,
    updateSubject,
    deactivateSubject,
};

