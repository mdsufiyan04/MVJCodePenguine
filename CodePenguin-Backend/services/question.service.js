const pool = require("../config/db");

// ── Metadata validation schemas per question type ──

const METADATA_RULES = {
    coding: {
        required: ["testCases"],
        optional: ["starterCode"],
    },
    mcq: {
        required: ["options", "correctOption"],
        optional: ["negativeMarks"],
    },
    theory: {
        required: [],
        optional: ["expectedAnswer", "evaluationType"],
    },
    sql: {
        required: ["testCases"],
        optional: ["starterCode", "expectedQuery"],
    },
    output: {
        required: ["codeSnippet", "expectedOutput"],
        optional: ["language"],
    },
    debugging: {
        required: ["buggyCode"],
        optional: ["fixedCode", "language", "hints"],
    },
};

/**
 * Validate metadata structure based on question type.
 * Throws an error with a descriptive message if validation fails.
 */
function validateMetadata(type, metadata) {
    const rules = METADATA_RULES[type];
    if (!rules) return; // unknown type — skip validation

    for (const field of rules.required) {
        if (metadata[field] === undefined || metadata[field] === null) {
            throw new Error(
                `Metadata for type "${type}" requires field "${field}"`
            );
        }
    }
}

// ── CRUD Operations ─────────────────────────────

/**
 * Create a question with metadata (transactional).
 */
async function createQuestion(data) {
    const {
        title,
        description,
        type,
        difficulty,
        subject,
        topic,
        tags,
        marks,
        time_limit,
        memory_limit,
        constraints,
        hints,
        editorial,
        created_by,
        metadata,
    } = data;

    // Validate metadata if provided
    if (metadata) {
        validateMetadata(type, metadata);
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        // Insert core question
        const questionResult = await client.query(
            `INSERT INTO questions
        (title, description, type, difficulty, subject, topic,
         tags, marks, time_limit, memory_limit,
         constraints, hints, editorial, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
            [
                title,
                description,
                type,
                difficulty,
                subject,
                topic || null,
                tags || [],
                marks || 1,
                time_limit || null,
                memory_limit || null,
                constraints || null,
                hints || null,
                editorial || null,
                created_by || null,
            ]
        );

        const question = questionResult.rows[0];

        // Insert metadata if provided
        let meta = null;
        if (metadata && Object.keys(metadata).length > 0) {
            const metaResult = await client.query(
                `INSERT INTO question_metadata (question_id, metadata)
         VALUES ($1, $2)
         RETURNING *`,
                [question.id, JSON.stringify(metadata)]
            );
            meta = metaResult.rows[0].metadata;
        }

        await client.query("COMMIT");

        return { ...question, metadata: meta };
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Get paginated, filtered list of questions.
 *
 * Supported filters:
 *   type, difficulty, subject, topic, search,
 *   includeInactive, page, limit
 */
async function getQuestions(filters = {}) {
    const {
        type,
        difficulty,
        subject,
        topic,
        search,
        includeInactive = false,
        page = 1,
        limit = 20,
    } = filters;

    // Clamp limit to prevent unlimited queries
    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    // Default: only active questions
    if (!includeInactive) {
        conditions.push(`q.is_active = true`);
    }

    if (type) {
        conditions.push(`q.type = $${paramIndex++}`);
        params.push(type);
    }

    if (difficulty) {
        conditions.push(`q.difficulty = $${paramIndex++}`);
        params.push(difficulty);
    }

    if (subject) {
        conditions.push(`q.subject = $${paramIndex++}`);
        params.push(subject);
    }

    if (topic) {
        conditions.push(`q.topic ILIKE $${paramIndex++}`);
        params.push(`%${topic}%`);
    }

    if (search) {
        conditions.push(
            `(q.title ILIKE $${paramIndex} OR q.description ILIKE $${paramIndex})`
        );
        params.push(`%${search}%`);
        paramIndex++;
    }

    const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    // Get total count for pagination info
    const countResult = await pool.query(
        `SELECT COUNT(*) FROM questions q ${whereClause}`,
        params
    );
    const totalCount = parseInt(countResult.rows[0].count);

    // Get paginated results with metadata
    const result = await pool.query(
        `SELECT q.*, qm.metadata
     FROM questions q
     LEFT JOIN question_metadata qm ON qm.question_id = q.id
     ${whereClause}
     ORDER BY q.created_at DESC
     LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
        [...params, safeLimit, offset]
    );

    return {
        questions: result.rows,
        pagination: {
            page: safePage,
            limit: safeLimit,
            totalCount,
            totalPages: Math.ceil(totalCount / safeLimit),
        },
    };
}

/**
 * Get a single question by ID (with metadata).
 */
async function getQuestionById(id) {
    const result = await pool.query(
        `SELECT q.*, qm.metadata
     FROM questions q
     LEFT JOIN question_metadata qm ON qm.question_id = q.id
     WHERE q.id = $1`,
        [id]
    );
    return result.rows[0] || null;
}

/**
 * Partial update — only updates fields present in the data object.
 * Uses a transaction to update both questions and metadata atomically.
 */
async function updateQuestion(id, data) {
    const allowedFields = [
        "title",
        "description",
        "type",
        "difficulty",
        "subject",
        "topic",
        "tags",
        "marks",
        "time_limit",
        "memory_limit",
        "constraints",
        "hints",
        "editorial",
    ];

    // Build dynamic SET clause — only for fields that were provided
    const setClauses = [];
    const params = [];
    let paramIndex = 1;

    for (const field of allowedFields) {
        if (data[field] !== undefined) {
            setClauses.push(`${field} = $${paramIndex++}`);
            params.push(data[field]);
        }
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        let question;

        if (setClauses.length > 0) {
            // Always update updated_at
            setClauses.push(`updated_at = now()`);
            params.push(id);

            const result = await client.query(
                `UPDATE questions
         SET ${setClauses.join(", ")}
         WHERE id = $${paramIndex}
         RETURNING *`,
                params
            );

            if (result.rowCount === 0) {
                await client.query("ROLLBACK");
                return null;
            }

            question = result.rows[0];
        } else {
            // No core fields to update — fetch existing
            const result = await client.query(
                `SELECT * FROM questions WHERE id = $1`,
                [id]
            );
            if (result.rowCount === 0) {
                await client.query("ROLLBACK");
                return null;
            }
            question = result.rows[0];
        }

        // Update metadata if provided
        let meta = null;
        if (data.metadata !== undefined) {
            // Validate metadata if question type is known
            const qType = data.type || question.type;
            validateMetadata(qType, data.metadata);

            const metaResult = await client.query(
                `INSERT INTO question_metadata (question_id, metadata)
         VALUES ($1, $2)
         ON CONFLICT (question_id)
         DO UPDATE SET metadata = $2
         RETURNING *`,
                [id, JSON.stringify(data.metadata)]
            );
            meta = metaResult.rows[0].metadata;
        } else {
            // Fetch existing metadata
            const metaResult = await client.query(
                `SELECT metadata FROM question_metadata WHERE question_id = $1`,
                [id]
            );
            meta = metaResult.rows[0]?.metadata || null;
        }

        await client.query("COMMIT");
        return { ...question, metadata: meta };
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Soft delete — set is_active = false.
 */
async function deactivateQuestion(id) {
    const result = await pool.query(
        `UPDATE questions
     SET is_active = false, updated_at = now()
     WHERE id = $1
     RETURNING *`,
        [id]
    );
    return result.rows[0] || null;
}

/**
 * Restore — set is_active = true.
 */
async function activateQuestion(id) {
    const result = await pool.query(
        `UPDATE questions
     SET is_active = true, updated_at = now()
     WHERE id = $1
     RETURNING *`,
        [id]
    );
    return result.rows[0] || null;
}

module.exports = {
    createQuestion,
    getQuestions,
    getQuestionById,
    updateQuestion,
    deactivateQuestion,
    activateQuestion,
};

