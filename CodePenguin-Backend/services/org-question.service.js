/**
 * org-question.service.js
 *
 * CRUD for org-scoped question bank.
 * Uses the ORG DB pool (not global) — questions created here
 * are private to the org.
 *
 * Works with the new v3.0 schema:
 *   questions → question_mcq_details → question_mcq_options
 *             → question_code_details
 *             → question_descriptive_details
 *
 * Global questions (visible to all orgs) are managed via the
 * existing question.service.js which uses the global pool.
 */

const VALID_TYPES = [
    "mcq", "coding", "short_descriptive", "long_descriptive",
    "output_based", "debugging", "sql_query",
];

const VALID_DIFFICULTIES = ["easy", "medium", "hard"];

// ── MCQ Validation ────────────────────────────

function validateMcqOptions(options, allowMultipleCorrect) {
    if (!Array.isArray(options) || options.length < 2) {
        throw { status: 400, message: "MCQ must have at least 2 options" };
    }

    const correctCount = options.filter((o) => o.is_correct || o.isCorrect).length;
    if (correctCount === 0) {
        throw { status: 400, message: "MCQ must have at least 1 correct option" };
    }

    if (!allowMultipleCorrect && correctCount > 1) {
        throw {
            status: 400,
            message: "Multiple correct options found but allowMultipleCorrectAnswers is false",
        };
    }
}

// ── Create ────────────────────────────────────

async function createQuestion(pool, data) {
    const {
        type, subject_id, topic, difficulty, title, description,
        marks, negative_marks, negative_marking_type,
        tags, is_reusable,
        // MCQ-specific
        allow_multiple_correct_answers, explanation, options,
        // Code-specific (ALL industry-standard fields)
        expected_output, test_cases, hints,
        constraints, input_format, output_format, editorial, difficulty_rating,
        cpu_time_limit, memory_limit, language_templates, solution_code_per_lang,
        // Descriptive-specific
        expected_answer, word_limit, rubric, eval_type,
        // Creator
        created_by,
        // Batch tracking (optional)
        batch_id,
    } = data;

    if (!VALID_TYPES.includes(type)) {
        throw { status: 400, message: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}` };
    }
    if (!VALID_DIFFICULTIES.includes(difficulty)) {
        throw { status: 400, message: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}` };
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        // 1. Insert into unified questions table
        const qResult = await client.query(
            `INSERT INTO questions
                (type, subject_id, topic, difficulty, title, description,
                 default_marks, default_negative_marks, default_negative_type,
                 tags, is_reusable, created_by, batch_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
             RETURNING *`,
            [
                type,
                subject_id || null,
                topic || null,
                difficulty,
                title,
                description || null,
                marks || 1,
                negative_marks || 0,
                negative_marking_type || "none",
                tags || [],
                is_reusable !== false,
                created_by,
                batch_id || null,
            ]
        );

        const question = qResult.rows[0];
        const questionId = question.id;

        // 2. MCQ details + options
        if (type === "mcq") {
            const allowMultiple = allow_multiple_correct_answers || false;
            validateMcqOptions(options, allowMultiple);

            await client.query(
                `INSERT INTO question_mcq_details (question_id, allow_multiple_correct, explanation)
                 VALUES ($1, $2, $3)`,
                [questionId, allowMultiple, explanation || null]
            );

            for (let i = 0; i < options.length; i++) {
                const opt = options[i];
                await client.query(
                    `INSERT INTO question_mcq_options (question_id, option_text, is_correct, display_order)
                     VALUES ($1, $2, $3, $4)`,
                    [questionId, opt.text, opt.is_correct || false, i]
                );
            }

            // Attach options to return object
            question.options = options.map((o, i) => ({
                text: o.text,
                is_correct: o.is_correct || false,
                display_order: i,
            }));
            question.mcq_details = { allow_multiple_correct: allowMultiple, explanation };
        }

        // 3. Code details
        if (["coding", "output_based", "debugging", "sql_query"].includes(type)) {
            await client.query(
                `INSERT INTO question_code_details
                    (question_id, expected_output,
                     test_cases, hints,
                     constraints, input_format, output_format, editorial, difficulty_rating,
                     cpu_time_limit, memory_limit, language_templates, solution_code_per_lang)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
                [
                    questionId,
                    expected_output || null,
                    JSON.stringify(test_cases || []),
                    hints || [],
                    constraints || null,
                    input_format || null,
                    output_format || null,
                    editorial || null,
                    difficulty_rating || null,
                    cpu_time_limit || 5.0,
                    memory_limit || 256000,
                    JSON.stringify(language_templates || {}),
                    JSON.stringify(solution_code_per_lang || {}),
                ]
            );
            question.code_details = {
                expected_output, test_cases, hints,
                constraints, input_format, output_format,
                cpu_time_limit: cpu_time_limit || 5.0,
                memory_limit: memory_limit || 256000,
                language_templates: language_templates || {},
                solution_code_per_lang: solution_code_per_lang || {},
            };
        }

        // 4. Descriptive details
        if (["short_descriptive", "long_descriptive"].includes(type)) {
            await client.query(
                `INSERT INTO question_descriptive_details
                    (question_id, expected_answer, word_limit, rubric, eval_type)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    questionId,
                    expected_answer || null,
                    word_limit || null,
                    rubric || null,
                    eval_type || "manual",
                ]
            );
            question.descriptive_details = { expected_answer, word_limit, rubric, eval_type };
        }

        await client.query("COMMIT");
        return question;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// ── Get (paginated + filtered) ────────────────

async function getQuestions(pool, filters = {}) {
    const {
        type, difficulty, subjectId, topic, search,
        createdBy,
        includeInactive = false,
        sortBy = "created_at", sortOrder = "desc",
        page = 1, limit = 20,
    } = filters;

    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    // ── Whitelist of allowed sort columns (prevents SQL injection) ──
    const ALLOWED_SORT_COLUMNS = {
        created_at: "q.created_at",
        updated_at: "q.updated_at",
        title: "q.title",
        difficulty: "q.difficulty",
        type: "q.type",
        default_marks: "q.default_marks",
        topic: "q.topic",
    };

    const sortColumn = ALLOWED_SORT_COLUMNS[sortBy] || "q.created_at";
    const safeSortOrder = sortOrder?.toLowerCase() === "asc" ? "ASC" : "DESC";

    const conditions = [];
    const params = [];
    let idx = 1;

    if (!includeInactive) {
        conditions.push(`q.is_active = true`);
    }
    if (type) {
        conditions.push(`q.type = $${idx++}`);
        params.push(type);
    }
    if (difficulty) {
        conditions.push(`q.difficulty = $${idx++}`);
        params.push(difficulty);
    }
    if (subjectId) {
        conditions.push(`q.subject_id = $${idx++}`);
        params.push(subjectId);
    }
    if (topic) {
        conditions.push(`q.topic ILIKE $${idx++}`);
        params.push(`%${topic}%`);
    }
    if (search) {
        conditions.push(`(q.title ILIKE $${idx} OR q.description ILIKE $${idx})`);
        params.push(`%${search}%`);
        idx++;
    }
    // ── Role-based scoping: admin sees only their own questions ──
    if (createdBy) {
        conditions.push(`q.created_by = $${idx++}`);
        params.push(createdBy);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
        `SELECT COUNT(*) FROM questions q ${where}`,
        params
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
        `SELECT q.*, s.display_name AS subject_name
         FROM questions q
         LEFT JOIN subjects s ON s.id = q.subject_id
         ${where}
         ORDER BY ${sortColumn} ${safeSortOrder}
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, safeLimit, offset]
    );

    return {
        questions: result.rows,
        pagination: {
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        },
    };
}


// ── Get By ID (with type-specific details) ────

async function getQuestionById(pool, id) {
    const result = await pool.query(
        `SELECT q.*, s.display_name AS subject_name
         FROM questions q
         LEFT JOIN subjects s ON s.id = q.subject_id
         WHERE q.id = $1`,
        [id]
    );
    if (result.rowCount === 0) return null;

    const question = result.rows[0];

    // Enrich with type-specific details
    if (question.type === "mcq") {
        const detailResult = await pool.query(
            `SELECT * FROM question_mcq_details WHERE question_id = $1`,
            [id]
        );
        question.mcqDetails = detailResult.rows[0] || null;

        const optResult = await pool.query(
            `SELECT id, option_text, is_correct, display_order
             FROM question_mcq_options
             WHERE question_id = $1
             ORDER BY display_order`,
            [id]
        );
        question.options = optResult.rows;
    }

    if (["coding", "output_based", "debugging", "sql_query"].includes(question.type)) {
        const codeResult = await pool.query(
            `SELECT * FROM question_code_details WHERE question_id = $1`,
            [id]
        );
        question.codeDetails = codeResult.rows[0] || null;
    }

    if (["short_descriptive", "long_descriptive"].includes(question.type)) {
        const descResult = await pool.query(
            `SELECT * FROM question_descriptive_details WHERE question_id = $1`,
            [id]
        );
        question.descriptiveDetails = descResult.rows[0] || null;
    }

    return question;
}

// ── Update ────────────────────────────────────

async function updateQuestion(pool, id, data) {
    const allowedCore = [
        "title", "description", "difficulty", "topic",
        "default_marks", "default_negative_marks", "default_negative_type",
        "tags",
    ];

    const fieldMap = {
        title: "title",
        description: "description",
        difficulty: "difficulty",
        topic: "topic",
        marks: "default_marks",
        negativeMarks: "default_negative_marks",
        negativeMarkingType: "default_negative_type",
        tags: "tags",
        subjectId: "subject_id",
    };

    const setClauses = [];
    const params = [];
    let idx = 1;

    for (const [camel, dbCol] of Object.entries(fieldMap)) {
        if (data[camel] !== undefined) {
            setClauses.push(`${dbCol} = $${idx++}`);
            params.push(data[camel]);
        }
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        let question;

        if (setClauses.length > 0) {
            setClauses.push("updated_at = now()");
            params.push(id);

            const result = await client.query(
                `UPDATE questions SET ${setClauses.join(", ")}
                 WHERE id = $${idx}
                 RETURNING *`,
                params
            );

            if (result.rowCount === 0) {
                await client.query("ROLLBACK");
                return null;
            }
            question = result.rows[0];
        } else {
            const result = await client.query(
                `SELECT * FROM questions WHERE id = $1`, [id]
            );
            if (result.rowCount === 0) {
                await client.query("ROLLBACK");
                return null;
            }
            question = result.rows[0];
        }

        // Update MCQ options if provided
        if (question.type === "mcq" && data.options) {
            const allowMultiple = data.allowMultipleCorrectAnswers != null
                ? data.allowMultipleCorrectAnswers
                : (await client.query(
                    `SELECT allow_multiple_correct FROM question_mcq_details WHERE question_id = $1`,
                    [id]
                )).rows[0]?.allow_multiple_correct || false;

            validateMcqOptions(data.options, allowMultiple);

            // Replace all options
            await client.query(
                `DELETE FROM question_mcq_options WHERE question_id = $1`,
                [id]
            );

            for (let i = 0; i < data.options.length; i++) {
                const opt = data.options[i];
                await client.query(
                    `INSERT INTO question_mcq_options (question_id, option_text, is_correct, display_order)
                     VALUES ($1, $2, $3, $4)`,
                    [id, opt.text, opt.isCorrect || false, i]
                );
            }

            // Update MCQ details if changed
            if (data.allowMultipleCorrectAnswers !== undefined || data.explanation !== undefined) {
                await client.query(
                    `UPDATE question_mcq_details
                     SET allow_multiple_correct = COALESCE($2, allow_multiple_correct),
                         explanation = COALESCE($3, explanation)
                     WHERE question_id = $1`,
                    [id, data.allowMultipleCorrectAnswers, data.explanation]
                );
            }
        }

        await client.query("COMMIT");
        return await getQuestionById(pool, id);
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// ── Import from Global Bank ───────────────────

/**
 * Imports a coding question from the Global DB into the Org DB as a read-only copy.
 *
 * @param {object} orgPool - The org's database pool
 * @param {object} globalPool - The global database pool
 * @param {string} globalQuestionId - UUID of the question in the Global DB
 * @param {string} importedBy - userId of the admin/faculty importing it
 * @returns {object} The locally-created question object
 */
async function importGlobalCodingQuestion(orgPool, globalPool, globalQuestionId, importedBy) {
    // 1. Check if already imported into this org
    const existing = await orgPool.query(
        `SELECT id, global_question_id FROM questions
         WHERE global_question_id = $1 AND is_imported_global = true LIMIT 1`,
        [globalQuestionId]
    );
    if (existing.rowCount > 0) {
        // Return the existing local copy instead of creating a duplicate
        return await getQuestionById(orgPool, existing.rows[0].id);
    }

    // 2. Fetch the source question from the Global DB
    const globalQ = await globalPool.query(
        `SELECT q.*, s.display_name AS subject_name
         FROM questions q
         LEFT JOIN subjects s ON s.id = q.subject_id
         WHERE q.id = $1 AND q.is_active = true`,
        [globalQuestionId]
    );
    if (globalQ.rowCount === 0) {
        throw { status: 404, message: "Coding question not found in global bank or is inactive" };
    }
    const src = globalQ.rows[0];

    // Only coding-type questions can be imported this way
    const IMPORTABLE_TYPES = ["coding", "output_based", "debugging", "sql_query"];
    if (!IMPORTABLE_TYPES.includes(src.type)) {
        throw { status: 400, message: `Only coding-type questions can be imported. This question is type '${src.type}'` };
    }

    // 3. Fetch the code details (including ALL test cases — Org DB stores the full copy)
    const globalCode = await globalPool.query(
        `SELECT expected_output, test_cases, hints,
                cpu_time_limit, memory_limit, constraints, input_format, output_format,
                editorial, difficulty_rating, language_templates, solution_code_per_lang
         FROM question_code_details WHERE question_id = $1`,
        [globalQuestionId]
    );
    const codeDetails = globalCode.rows[0] || {};

    // 4. Find or create a matching local subject (by name)
    let localSubjectId = null;
    if (src.subject_name) {
        const subjectResult = await orgPool.query(
            `SELECT id FROM subjects WHERE display_name = $1 OR name = $1 LIMIT 1`,
            [src.subject_name]
        );
        localSubjectId = subjectResult.rows[0]?.id || null;
    }

    // 5. Transactionally insert the question copy into the Org DB
    const client = await orgPool.connect();
    try {
        await client.query("BEGIN");

        const qResult = await client.query(
            `INSERT INTO questions
                (type, subject_id, topic, difficulty, title, description,
                 default_marks, default_negative_marks, default_negative_type,
                 tags, is_reusable, created_by,
                 is_imported_global, global_question_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, true, $13)
             RETURNING *`,
            [
                src.type,
                localSubjectId,
                src.topic || null,
                src.difficulty,
                src.title,
                src.description || null,
                src.default_marks || 1,
                src.default_negative_marks || 0,
                src.default_negative_type || "none",
                src.tags || [],
                true,          // is_reusable
                importedBy,
                globalQuestionId,
            ]
        );

        const localQuestion = qResult.rows[0];
        const localId = localQuestion.id;

        await client.query(
            `INSERT INTO question_code_details
                (question_id, expected_output,
                 test_cases, hints,
                 constraints, input_format, output_format, editorial, difficulty_rating,
                 cpu_time_limit, memory_limit, language_templates, solution_code_per_lang)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
            [
                localId,
                codeDetails.expected_output || null,
                JSON.stringify(codeDetails.test_cases || []),
                codeDetails.hints || [],
                codeDetails.constraints || null,
                codeDetails.input_format || null,
                codeDetails.output_format || null,
                codeDetails.editorial || null,
                codeDetails.difficulty_rating || null,
                codeDetails.cpu_time_limit || 5.0,
                codeDetails.memory_limit || 256000,
                JSON.stringify(codeDetails.language_templates || {}),
                JSON.stringify(codeDetails.solution_code_per_lang || {}),
            ]
        );

        await client.query("COMMIT");

        localQuestion.codeDetails = {
            language_templates: codeDetails.language_templates || {},
            solution_code_per_lang: codeDetails.solution_code_per_lang || {},
            constraints: codeDetails.constraints || null,
            input_format: codeDetails.input_format || null,
            output_format: codeDetails.output_format || null,
            cpu_time_limit: codeDetails.cpu_time_limit || 5.0,
            memory_limit: codeDetails.memory_limit || 256000,
            total_test_cases: (codeDetails.test_cases || []).length,
        };

        return localQuestion;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// ── Deactivate / Activate ─────────────────────

async function deactivateQuestion(pool, id) {
    const result = await pool.query(
        `UPDATE questions SET is_active = false, updated_at = now()
         WHERE id = $1 RETURNING *`,
        [id]
    );
    return result.rows[0] || null;
}

async function activateQuestion(pool, id) {
    const result = await pool.query(
        `UPDATE questions SET is_active = true, updated_at = now()
         WHERE id = $1 RETURNING *`,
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
    importGlobalCodingQuestion,
};

