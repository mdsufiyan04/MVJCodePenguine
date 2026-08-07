/**
 * assessment-taking.service.js
 *
 * Business logic for the student assessment-taking lifecycle.
 * Pool-agnostic — works with both globalPool and orgPool.
 *
 * IMPORTANT: The submissions table name differs:
 *   - Global DB:  "assessment_submissions"
 *   - Org DB:     "submissions"
 * All functions accept a `cfg` object with `submissionsTable` to handle this.
 */

const judge0 = require("./judge0.service");

// ══════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════

/**
 * Verify the student has started and is still in_progress.
 * Accepts an optional userEmail for the email-only invite fallback:
 * email-invited students have user_id IS NULL until they first call /start or /take.
 */
async function requireInProgress(pool, assessmentId, userId, userEmail = null) {
    let result = await pool.query(
        `SELECT status, question_order, started_at
         FROM assessment_invitees
         WHERE assessment_id = $1 AND user_id = $2`,
        [assessmentId, userId]
    );

    // Email-only invite fallback: the row may still have user_id IS NULL if the
    // upgrade in /start or /take hasn't persisted for this session yet.
    if (result.rowCount === 0 && userEmail) {
        const safeEmail = userEmail.toLowerCase().trim();
        const emailResult = await pool.query(
            `SELECT status, question_order, started_at
             FROM assessment_invitees
             WHERE assessment_id = $1 AND user_id IS NULL AND LOWER(email) = LOWER($2)`,
            [assessmentId, safeEmail]
        );
        if (emailResult.rowCount > 0) {
            // Upgrade the row so subsequent calls find it by user_id.
            await pool.query(
                `UPDATE assessment_invitees
                 SET user_id = $1
                 WHERE assessment_id = $2 AND user_id IS NULL AND LOWER(email) = LOWER($3)`,
                [userId, assessmentId, safeEmail]
            );
            result = emailResult;
        }
    }

    // ── Elective JIT fallback ─────────────────────────────────────────────────
    // If still not found, check if the student is enrolled in an elective
    // that has this assessment. This handles the case where /start ran on a
    // different pool replica or the row was deleted; mirrors getMyAssessments logic.
    if (result.rowCount === 0 && userId) {
        const electiveCheck = await pool.query(
            `SELECT 1
             FROM elective_assessments ea
             JOIN elective_students   es ON es.elective_id = ea.elective_id
             WHERE ea.assessment_id = $1
               AND es.student_id   = $2
             LIMIT 1`,
            [assessmentId, userId]
        );
        if (electiveCheck.rowCount > 0) {
            // JIT-invite and mark as in_progress so they can continue.
            const safeEmail = userEmail ? userEmail.toLowerCase().trim() : '';
            await pool.query(
                `INSERT INTO assessment_invitees
                     (assessment_id, email, user_id, source, status)
                 VALUES ($1, $2, $3, 'elective', 'invited')
                 ON CONFLICT (assessment_id, user_id) WHERE user_id IS NOT NULL DO NOTHING`,
                [assessmentId, safeEmail, userId]
            );
            // Re-fetch the row we just created
            result = await pool.query(
                `SELECT status, question_order, started_at
                 FROM assessment_invitees
                 WHERE assessment_id = $1 AND user_id = $2`,
                [assessmentId, userId]
            );
        }
    }

    if (result.rowCount === 0) {
        throw { status: 403, message: "You are not invited to this assessment" };
    }

    const invitee = result.rows[0];
    if (invitee.status === "submitted" || invitee.status === "completed" || invitee.status === "disqualified") {
        throw { status: 409, message: "Assessment already submitted" };
    }
    if (!invitee.question_order) {
        throw { status: 400, message: "You have not started this assessment. Call /start first." };
    }

    return invitee;
}


// ══════════════════════════════════════════════
//  ANSWER SAVE / RETRIEVE
// ══════════════════════════════════════════════

/**
 * Safely parse an answer that may be:
 *   - A proper JSONB value (pg returns as JS object/array) — returned as-is
 *   - A legacy double-encoded string (old bug) — parsed once with JSON.parse
 * Returns the parsed value, or null if unparseable.
 */
function parseAnswer(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "string") {
        try { return JSON.parse(raw); } catch (_) { return null; }
    }
    return raw;
}

/**
 * Grade a single MCQ answer.
 * Compares the student's selected option UUIDs against the correct ones.
 * Handles full-correct, partial, and negative marking.
 * Returns { score, isCorrect }.
 */
async function gradeMcq(pool, { questionId, selectedIds, marks, negativeMarkingEnabled,
    negativeMarkingType, negativeValue, partialMarking }) {
    if (!selectedIds || selectedIds.length === 0) return { score: 0, isCorrect: false };

    const correctResult = await pool.query(
        `SELECT id FROM question_mcq_options
         WHERE question_id = $1 AND is_correct = true
         ORDER BY display_order`,
        [questionId]
    );
    const correctIds = correctResult.rows.map(r => r.id);

    const isFullyCorrect =
        correctIds.length === selectedIds.length &&
        correctIds.every(id => selectedIds.includes(id));

    let score = 0;
    if (isFullyCorrect) {
        score = marks;
    } else if (partialMarking) {
        const correctlySelected = selectedIds.filter(id => correctIds.includes(id));
        score = correctIds.length > 0
            ? (correctlySelected.length / correctIds.length) * marks
            : 0;
    } else if (negativeMarkingEnabled && selectedIds.length > 0) {
        if (negativeMarkingType === "fixed") {
            score = -(parseFloat(negativeValue) || 0);
        } else if (negativeMarkingType === "percentage") {
            score = -(marks * (parseFloat(negativeValue) || 0) / 100);
        }
    }

    return { score, isCorrect: isFullyCorrect };
}

/**
 * Save or update an answer for a single question.
 *
 * @param {object} pool - DB pool (globalPool or orgPool)
 * @param {object} data - { assessmentId, userId, questionId, answer }
 * @param {object} cfg  - { submissionsTable: "assessment_submissions" | "submissions" }
 */
async function saveAnswer(pool, { assessmentId, userId, userEmail = null, questionId, answer }, cfg) {
    await requireInProgress(pool, assessmentId, userId, userEmail);

    const table = cfg.submissionsTable;

    // Fetch question metadata (type + marking config)
    const aqResult = await pool.query(
        `SELECT COALESCE(aq.marks, q.default_marks) AS marks,
                aq.negative_marking_enabled, aq.negative_marking_type,
                aq.negative_value, aq.partial_marking,
                q.type AS question_type
         FROM assessment_questions aq
         JOIN questions q ON q.id = aq.question_id
         WHERE aq.assessment_id = $1 AND aq.question_id = $2`,
        [assessmentId, questionId]
    );

    if (aqResult.rowCount === 0) {
        throw { status: 404, message: "Question is not part of this assessment" };
    }

    const aq = aqResult.rows[0];
    const marks = parseFloat(aq.marks) || 0;

    // ── Grade MCQs immediately on save ──────────────────────────────
    // This keeps submissions.score always up-to-date so submitAssessment
    // can simply SUM the score column — no re-grading needed at submit time.
    let score = null;
    let autoGraded = false;

    if (aq.question_type === "mcq") {
        // answer is a plain JS array of option UUIDs — DO NOT JSON.stringify;
        // pg will encode it as JSONB automatically.
        const selectedIds = Array.isArray(answer) ? answer : [];
        const graded = await gradeMcq(pool, {
            questionId,
            selectedIds,
            marks,
            negativeMarkingEnabled: aq.negative_marking_enabled,
            negativeMarkingType:    aq.negative_marking_type,
            negativeValue:          aq.negative_value,
            partialMarking:         aq.partial_marking,
        });
        score      = graded.score;
        autoGraded = true;
    }

    // ── Persist to DB ────────────────────────────────────────────────
    // submissions.answer is TEXT (not JSONB), so we store JSON.stringify(answer).
    // This produces '["uuid1","uuid2"]' — a valid JSON string.
    // parseAnswer() in the read path parses it back to a JS array.
    const result = await pool.query(
        `INSERT INTO ${table}
             (assessment_id, question_id, student_id, answer, max_score, score,
              auto_graded, graded_at, question_type, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7 THEN now() ELSE NULL END, $8, now())
         ON CONFLICT (assessment_id, question_id, student_id)
         DO UPDATE SET
             answer        = $4,
             score         = $6,
             auto_graded   = $7,
             graded_at     = CASE WHEN $7 THEN now() ELSE ${table}.graded_at END,
             question_type = $8,
             submitted_at  = now()
         RETURNING id, answer, score, submitted_at`,
        [assessmentId, questionId, userId, JSON.stringify(answer), marks, score, autoGraded, aq.question_type]
    );

    return result.rows[0];
}

/**
 * Get all saved answers for a student in an assessment (for resume).
 */
async function getSavedAnswers(pool, assessmentId, userId, cfg, userEmail = null) {
    await requireInProgress(pool, assessmentId, userId, userEmail);

    const table = cfg.submissionsTable;

    const result = await pool.query(
        `SELECT question_id, answer, submitted_at
         FROM ${table}
         WHERE assessment_id = $1 AND student_id = $2
         ORDER BY submitted_at DESC`,
        [assessmentId, userId]
    );

    return result.rows.map((row) => ({
        questionId: row.question_id,
        answer: parseAnswer(row.answer),  // handles legacy double-encoded rows
        submittedAt: row.submitted_at,
    }));
}

// ══════════════════════════════════════════════
//  CODE AUTOSAVE
// ══════════════════════════════════════════════

/**
 * Autosave code draft (no evaluation).
 */
async function autosaveCode(pool, { assessmentId, userId, userEmail = null, questionId, language, code }) {
    await requireInProgress(pool, assessmentId, userId, userEmail);

    const result = await pool.query(
        `INSERT INTO assessment_code_drafts (assessment_id, question_id, student_id, language, code, updated_at)
         VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (assessment_id, question_id, student_id)
         DO UPDATE SET language = $4, code = $5, updated_at = now()
         RETURNING *`,
        [assessmentId, questionId, userId, language, code]
    );

    return result.rows[0];
}

/**
 * Get autosaved code for a question.
 */
async function getSavedCode(pool, { assessmentId, userId, questionId, language }) {
    const whereClause = language ? `AND language = $4` : "";
    const params = language
        ? [assessmentId, questionId, userId, language]
        : [assessmentId, questionId, userId];

    const result = await pool.query(
        `SELECT language, code, updated_at
         FROM assessment_code_drafts
         WHERE assessment_id = $1 AND question_id = $2 AND student_id = $3
         ${whereClause}
         ORDER BY updated_at DESC
         LIMIT 1`,
        params
    );

    return result.rowCount === 0 ? null : result.rows[0];
}

// ══════════════════════════════════════════════
//  HEARTBEAT (TIMER PERSISTENCE)
// ══════════════════════════════════════════════

/**
 * Update remaining time for the student.
 */
async function updateHeartbeat(pool, { assessmentId, userId, userEmail = null, remainingTime }) {
    await requireInProgress(pool, assessmentId, userId, userEmail);

    const result = await pool.query(
        `INSERT INTO assessment_heartbeats (assessment_id, student_id, remaining_time, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (assessment_id, student_id)
         DO UPDATE SET remaining_time = $3, updated_at = now()
         RETURNING *`,
        [assessmentId, userId, remainingTime]
    );

    return result.rows[0];
}

/**
 * Get remaining time (for resume).
 */
async function getHeartbeat(pool, assessmentId, userId) {
    // Compute remaining time authoritatively from the server.
    // Formula: remaining = (started_at + duration_minutes) - now()
    // This is immune to client clock skew — all students get the same truth.
    const result = await pool.query(
        `SELECT
             ai.started_at,
             a.duration_minutes,
             a.end_time,
             GREATEST(0, LEAST(
                 -- time from start, capped by duration
                 EXTRACT(EPOCH FROM (ai.started_at + (a.duration_minutes || ' minutes')::interval - now()))::int,
                 -- also cap by absolute end_time if set
                 CASE WHEN a.end_time IS NOT NULL
                      THEN EXTRACT(EPOCH FROM (a.end_time - now()))::int
                      ELSE 999999
                 END
             )) AS remaining_seconds
         FROM assessment_invitees ai
         JOIN assessments a ON a.id = ai.assessment_id
         WHERE ai.assessment_id = $1 AND ai.user_id = $2`,
        [assessmentId, userId]
    );

    if (result.rowCount === 0) {
        throw { status: 404, message: "Assessment session not found" };
    }

    const row = result.rows[0];

    if (!row.started_at) {
        // Not started yet — return full duration
        return {
            remainingTime: (row.duration_minutes || 60) * 60,
            updatedAt: null,
            isInitial: true,
        };
    }

    return {
        remainingTime: row.remaining_seconds,
        updatedAt:     new Date().toISOString(),
        isInitial:     false,
    };
}

// ══════════════════════════════════════════════
//  PROCTORING WARNINGS
// ══════════════════════════════════════════════

/**
 * Log a proctoring warning.
 */
async function logWarning(pool, { assessmentId, userId, type, message }) {
    const result = await pool.query(
        `INSERT INTO proctoring_warnings (assessment_id, student_id, type, message)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [assessmentId, userId, type, message || null]
    );

    const countResult = await pool.query(
        `SELECT COUNT(*) AS warning_count
         FROM proctoring_warnings
         WHERE assessment_id = $1 AND student_id = $2`,
        [assessmentId, userId]
    );

    return {
        warning: result.rows[0],
        totalWarnings: parseInt(countResult.rows[0].warning_count),
    };
}

/**
 * Get all warnings for a student in an assessment (admin use).
 */
async function getWarnings(pool, assessmentId, studentId) {
    const result = await pool.query(
        `SELECT id, type, message, created_at
         FROM proctoring_warnings
         WHERE assessment_id = $1 AND student_id = $2
         ORDER BY created_at ASC`,
        [assessmentId, studentId]
    );

    return result.rows;
}

// ══════════════════════════════════════════════
//  CODE EXECUTION (within assessment context)
// ══════════════════════════════════════════════

/**
 * Run code against test cases for a question within an assessment.
 * runAll = false → only visible test cases (student "Run")
 * runAll = true  → all test cases (student "Submit")
 */
async function runCode(pool, { assessmentId, userId, userEmail = null, questionId, code, language, runAll = false }) {
    await requireInProgress(pool, assessmentId, userId, userEmail);

    // Validate question is in the assessment
    const aqResult = await pool.query(
        `SELECT aq.marks FROM assessment_questions aq
         WHERE aq.assessment_id = $1 AND aq.question_id = $2`,
        [assessmentId, questionId]
    );

    if (aqResult.rowCount === 0) {
        throw { status: 404, message: "Question is not part of this assessment" };
    }

    // Get test cases + resource limits from question definition
    const codeResult = await pool.query(
        `SELECT test_cases, language AS default_language,
                COALESCE(cpu_time_limit, 5.0)::float  AS cpu_time_limit,
                COALESCE(memory_limit, 256000)::int   AS memory_limit
         FROM question_code_details WHERE question_id = $1`,
        [questionId]
    );

    if (codeResult.rowCount === 0 || !codeResult.rows[0].test_cases) {
        throw { status: 400, message: "No test cases configured" };
    }

    let testCases = codeResult.rows[0].test_cases;
    const { cpu_time_limit, memory_limit } = codeResult.rows[0];

    if (!runAll) {
        testCases = testCases.filter((tc) => !tc.is_hidden);
    }

    if (testCases.length === 0) {
        throw { status: 400, message: "No test cases available to run" };
    }

    // Map language to Judge0 ID
    const languageId = await judge0.getLanguageId(language);
    if (!languageId) {
        throw { status: 400, message: `Unsupported language: ${language}` };
    }

    // Build batch submissions with per-question resource limits
    const submissions = testCases.map((tc) => ({
        source_code: code,
        language_id: languageId,
        stdin: tc.input || "",
        expected_output: tc.expected_output || "",
        cpu_time_limit,
        memory_limit,
    }));

    // Send to Judge0
    const tokens = await judge0.createBatchSubmission(submissions);
    const tokenList = tokens.map((t) => t.token);

    // Poll for results
    const results = await judge0.pollBatchSubmissions(tokenList);

    // Build response
    const testResults = results.map((r, i) => ({
        testCase: i + 1,
        input: testCases[i].input || "",
        expectedOutput: testCases[i].expected_output || "",
        actualOutput: r.stdout ? r.stdout.trim() : "",
        status: judge0.mapJudge0Status(r.status?.id),
        passed: r.status?.id === 3,
        time: r.time,
        memory: r.memory,
        stderr: r.stderr || null,
        compileOutput: r.compile_output || null,
        isHidden: testCases[i].is_hidden || false,
    }));

    const passedCount = testResults.filter((r) => r.passed).length;

    return {
        totalTests: testResults.length,
        passed: passedCount,
        failed: testResults.length - passedCount,
        results: testResults.map((r) => {
            if (r.isHidden) {
                return {
                    testCase: r.testCase,
                    status: r.status,
                    passed: r.passed,
                    time: r.time,
                    memory: r.memory,
                    isHidden: true,
                };
            }
            return r;
        }),
    };
}

// ══════════════════════════════════════════════
//  SUBMIT CODE QUESTION (run ALL test cases + score)
// ══════════════════════════════════════════════

/**
 * Submit code for a coding question: runs against all test cases and stores score.
 */
async function submitCodeQuestion(pool, { assessmentId, userId, userEmail = null, questionId, code, language }, cfg) {
    const table = cfg.submissionsTable;

    const runResult = await runCode(pool, {
        assessmentId, userId, userEmail, questionId, code, language, runAll: true,
    });

    // Get marks and question type
    const aqResult = await pool.query(
        `SELECT COALESCE(aq.marks, q.default_marks) AS marks, q.type AS question_type
         FROM assessment_questions aq
         JOIN questions q ON q.id = aq.question_id
         WHERE aq.assessment_id = $1 AND aq.question_id = $2`,
        [assessmentId, questionId]
    );

    const maxMarks = parseInt(aqResult.rows[0]?.marks) || 0;
    const questionType = aqResult.rows[0]?.question_type || 'coding';
    const score = runResult.totalTests > 0
        ? (runResult.passed / runResult.totalTests) * maxMarks
        : 0;

    // Save as submission with score
    await pool.query(
        `INSERT INTO ${table} (assessment_id, question_id, student_id, answer, score, max_score, auto_graded, graded_at, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, now(), now())
         ON CONFLICT (assessment_id, question_id, student_id)
         DO UPDATE SET answer = $4, score = $5, max_score = $6, auto_graded = true, graded_at = now(), submitted_at = now()`,
        [assessmentId, questionId, userId, JSON.stringify({ code, language }), score, maxMarks]
    );


    return { score, maxScore: maxMarks, ...runResult };
}

// ══════════════════════════════════════════════
//  FINAL SUBMISSION
// ══════════════════════════════════════════════

/**
 * Submit the assessment: lock answers, auto-grade MCQs, calculate total score.
 */
async function submitAssessment(pool, { assessmentId, userId, userEmail = null }, cfg) {
    const invitee = await requireInProgress(pool, assessmentId, userId, userEmail);
    const table = cfg.submissionsTable;

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // ── 1. Determine which questions this student was assigned ─────────
        // If questions_per_student is set, each student only sees a subset.
        // We MUST calculate max_score and stats from THEIR subset only.
        const questionOrder = invitee.question_order;
        // questionOrder is { questionIds: [...], optionOrders: {...} }
        // It's stored as JSONB so pg returns it as a JS object already.
        const assignedQuestionIds = questionOrder?.questionIds || null;

        let allQMarks;
        if (assignedQuestionIds && assignedQuestionIds.length > 0) {
            // Fetch marks only for the student's assigned questions
            allQMarks = await client.query(
                `SELECT aq.question_id, COALESCE(aq.marks, q.default_marks) AS marks
                 FROM assessment_questions aq
                 JOIN questions q ON q.id = aq.question_id
                 WHERE aq.assessment_id = $1
                   AND aq.question_id = ANY($2::uuid[])`,
                [assessmentId, assignedQuestionIds]
            );
        } else {
            // No question_order stored (legacy / open-to-all without shuffle) → use all questions
            allQMarks = await client.query(
                `SELECT aq.question_id, COALESCE(aq.marks, q.default_marks) AS marks
                 FROM assessment_questions aq
                 JOIN questions q ON q.id = aq.question_id
                 WHERE aq.assessment_id = $1`,
                [assessmentId]
            );
        }

        let maxScore = 0;
        const assignedQIds = new Set(allQMarks.rows.map(r => r.question_id));
        for (const q of allQMarks.rows) maxScore += parseFloat(q.marks) || 0;

        // ── 2. Re-grade any MCQ submissions that were not yet auto-graded ──
        // (legacy rows from before saveAnswer was fixed, or answers that
        //  were saved without grading for any reason)
        const ungradedMcq = await client.query(
            `SELECT s.id, s.question_id, s.answer,
                    COALESCE(aq.marks, q.default_marks) AS marks,
                    aq.negative_marking_enabled, aq.negative_marking_type,
                    aq.negative_value, aq.partial_marking
             FROM ${table} s
             JOIN assessment_questions aq
                  ON aq.assessment_id = s.assessment_id AND aq.question_id = s.question_id
             JOIN questions q ON q.id = s.question_id
             WHERE s.assessment_id = $1 AND s.student_id = $2
               AND q.type = 'mcq'
               AND (s.auto_graded = false OR s.auto_graded IS NULL OR s.score IS NULL)`,
            [assessmentId, userId]
        );

        for (const sub of ungradedMcq.rows) {
            // parseAnswer handles both proper JSONB arrays and legacy double-encoded strings
            const parsed      = parseAnswer(sub.answer);
            const selectedIds = Array.isArray(parsed) ? parsed
                              : (parsed?.selected_options || parsed?.selectedOptions || []);
            const marks = parseFloat(sub.marks) || 0;

            const graded = await gradeMcq(client, {
                questionId:             sub.question_id,
                selectedIds,
                marks,
                negativeMarkingEnabled: sub.negative_marking_enabled,
                negativeMarkingType:    sub.negative_marking_type,
                negativeValue:          sub.negative_value,
                partialMarking:         sub.partial_marking,
            });

            await client.query(
                `UPDATE ${table}
                 SET score = $1, auto_graded = true, graded_at = now()
                 WHERE id = $2`,
                [graded.score, sub.id]
            );
        }

        // ── 3. Sum scores ONLY for assigned questions ──────────────────────
        // This is the key fix: if questions_per_student is set, don't count
        // submissions for questions outside the student's assigned subset.
        let sumResult;
        if (assignedQIds.size > 0) {
            const qIdsArray = [...assignedQIds];
            sumResult = await client.query(
                `SELECT
                     COALESCE(SUM(score), 0)                                    AS total_score,
                     COUNT(*)                                                     AS answered,
                     COUNT(*) FILTER (WHERE score > 0)                           AS correct,
                     COUNT(*) FILTER (WHERE score IS NOT NULL AND score <= 0)    AS wrong
                 FROM ${table}
                 WHERE assessment_id = $1 AND student_id = $2
                   AND question_id = ANY($3::uuid[])`,
                [assessmentId, userId, qIdsArray]
            );
        } else {
            sumResult = await client.query(
                `SELECT
                     COALESCE(SUM(score), 0)                                    AS total_score,
                     COUNT(*)                                                     AS answered,
                     COUNT(*) FILTER (WHERE score > 0)                           AS correct,
                     COUNT(*) FILTER (WHERE score IS NOT NULL AND score <= 0)    AS wrong
                 FROM ${table}
                 WHERE assessment_id = $1 AND student_id = $2`,
                [assessmentId, userId]
            );
        }
        const totalScore   = parseFloat(sumResult.rows[0].total_score) || 0;
        const answeredCount = parseInt(sumResult.rows[0].answered)      || 0;
        const correctCount  = parseInt(sumResult.rows[0].correct)       || 0;

        // ── 4. Time taken ───────────────────────────────────────────────────
        const startedAt  = invitee.started_at ? new Date(invitee.started_at) : null;
        const timeTaken  = startedAt
            ? Math.floor((Date.now() - startedAt.getTime()) / 1000)
            : null;

        // ── 5. Upsert assessment_results (all fields) ───────────────────────
        const percentage = maxScore > 0 ? (totalScore / maxScore) * 100 : 0;

        await client.query(
            `INSERT INTO assessment_results
                 (assessment_id, student_id, total_score, max_score, percentage,
                  started_at, time_taken_seconds, submitted_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, now())
             ON CONFLICT (assessment_id, student_id)
             DO UPDATE SET
                 total_score        = $3,
                 max_score          = $4,
                 percentage         = $5,
                 started_at         = COALESCE(assessment_results.started_at, $6),
                 time_taken_seconds = $7,
                 submitted_at       = now()`,
            [assessmentId, userId, totalScore, maxScore, percentage,
             startedAt, timeTaken]
        );

        // ── 5b. Recompute ranks for all students in this assessment ─────
        // ROW_NUMBER (not DENSE_RANK) so every student gets a unique rank.
        // Tiebreaker: earlier submitted_at wins the better rank.
        await client.query(
            `UPDATE assessment_results ar
             SET rank = ranked.new_rank
             FROM (
                 SELECT student_id,
                        ROW_NUMBER() OVER (
                            ORDER BY total_score DESC,
                                     submitted_at ASC NULLS LAST
                        ) AS new_rank
                 FROM assessment_results
                 WHERE assessment_id = $1
             ) ranked
             WHERE ar.assessment_id = $1
               AND ar.student_id = ranked.student_id`,
            [assessmentId]
        );

        // ── 6. Finalize invitee row ─────────────────────────────────────────
        await client.query(
            `UPDATE assessment_invitees
             SET status = 'submitted', submitted_at = now(), completed_at = now()
             WHERE assessment_id = $1 AND user_id = $2`,
            [assessmentId, userId]
        );

        await client.query("COMMIT");

        return {
            status: "submitted",
            assessmentId,
            score: totalScore,
            totalMarks: maxScore,
            percentage: Math.round(percentage * 100) / 100,
            answeredCount,
            correctCount,
            timeTakenSeconds: timeTaken,
        };
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

module.exports = {
    saveAnswer,
    getSavedAnswers,
    autosaveCode,
    getSavedCode,
    updateHeartbeat,
    getHeartbeat,
    logWarning,
    getWarnings,
    runCode,
    submitCodeQuestion,
    submitAssessment,
};

