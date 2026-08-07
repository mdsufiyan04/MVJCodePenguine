const pool = require("../config/db");
const judge0 = require("./judge0.service");
const questionService = require("./question.service");

/**
 * Submit code for a question.
 *
 * Flow:
 *   1. Validate question exists and has test cases
 *   2. Map language to Judge0 language_id
 *   3. Create submission record in DB (status: queued)
 *   4. Send batch to Judge0 (one per test case)
 *   5. Poll Judge0 for results
 *   6. Store individual test case results
 *   7. Update submission with final verdict
 */
async function submitCode({ questionId, userId, sourceCode, language }) {
    // 1. Fetch question + metadata
    const question = await questionService.getQuestionById(questionId);
    if (!question) {
        throw { status: 404, message: "Question not found" };
    }

    if (!question.metadata || !question.metadata.testCases || question.metadata.testCases.length === 0) {
        throw { status: 400, message: "Question has no test cases configured" };
    }

    // 2. Map language (async — fetches from Judge0 if cache empty)
    const languageId = await judge0.getLanguageId(language);
    if (!languageId) {
        const supported = await judge0.getSupportedLanguages();
        throw {
            status: 400,
            message: `Unsupported language: ${language}. Use GET /api/submissions/languages for supported list.`,
        };
    }

    const testCases = question.metadata.testCases;
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // 3. Create submission record
        const subResult = await client.query(
            `INSERT INTO submissions
        (question_id, user_id, source_code, language, language_id,
         status, total_test_cases)
       VALUES ($1, $2, $3, $4, $5, 'processing', $6)
       RETURNING *`,
            [questionId, userId, sourceCode, language, languageId, testCases.length]
        );
        const submission = subResult.rows[0];

        await client.query("COMMIT");

        // 4. Send batch to Judge0 (async — don't block the transaction)
        processSubmission(submission.id, sourceCode, languageId, testCases, question).catch(
            (err) => console.error(`Submission ${submission.id} processing error:`, err.message)
        );

        return {
            id: submission.id,
            status: "processing",
            totalTestCases: testCases.length,
            message: "Submission is being processed. Poll GET /api/submissions/:id for results.",
        };
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Process submission asynchronously — send to Judge0, poll, store results.
 */
async function processSubmission(submissionId, sourceCode, languageId, testCases, question) {
    try {
        // Build batch submissions
        const batchPayload = testCases.map((tc) => ({
            sourceCode,
            languageId,
            stdin: tc.input || "",
            expectedOutput: tc.output || null,
            cpuTimeLimit: question.time_limit || null,
            memoryLimit: question.memory_limit ? question.memory_limit * 1024 : null, // MB → KB
        }));

        // Send to Judge0
        const batchResult = await judge0.createBatchSubmission(batchPayload);
        const tokens = batchResult.map((t) => t.token);

        // Store Judge0 tokens
        await pool.query(
            `UPDATE submissions SET judge0_tokens = $1 WHERE id = $2`,
            [tokens, submissionId]
        );

        // Insert test case result placeholders
        for (let i = 0; i < testCases.length; i++) {
            await pool.query(
                `INSERT INTO test_case_results
          (submission_id, test_case_index, judge0_token, stdin, expected_output)
         VALUES ($1, $2, $3, $4, $5)`,
                [
                    submissionId,
                    i,
                    tokens[i],
                    testCases[i].input || "",
                    testCases[i].output || "",
                ]
            );
        }

        // Poll Judge0 until all are done
        const results = await judge0.pollBatchSubmissions(tokens);

        // Process results
        let passedCount = 0;
        let maxTime = 0;
        let maxMemory = 0;
        let finalStatus = "accepted";
        let compileOutput = null;
        let stderr = null;

        for (let i = 0; i < results.length; i++) {
            const r = results[i];
            const statusId = r.status?.id || r.status_id;
            const tcStatus = judge0.mapJudge0Status(statusId);

            const execTime = parseFloat(r.time) || 0;
            const memUsed = parseFloat(r.memory) || 0;

            if (tcStatus === "accepted") {
                passedCount++;
            } else if (finalStatus === "accepted") {
                // First failure determines overall status
                finalStatus = tcStatus;
            }

            if (execTime > maxTime) maxTime = execTime;
            if (memUsed > maxMemory) maxMemory = memUsed;

            if (r.compile_output) compileOutput = r.compile_output;
            if (r.stderr) stderr = r.stderr;

            // Update individual test case result
            await pool.query(
                `UPDATE test_case_results
         SET status = $1,
             actual_output = $2,
             execution_time = $3,
             memory_used = $4,
             message = $5
         WHERE submission_id = $6 AND test_case_index = $7`,
                [
                    tcStatus,
                    r.stdout || null,
                    execTime,
                    memUsed,
                    r.message || null,
                    submissionId,
                    i,
                ]
            );
        }

        // Update submission with final verdict
        await pool.query(
            `UPDATE submissions
       SET status = $1,
           passed_test_cases = $2,
           execution_time = $3,
           memory_used = $4,
           compile_output = $5,
           stderr = $6,
           finished_at = now()
       WHERE id = $7`,
            [finalStatus, passedCount, maxTime, maxMemory, compileOutput, stderr, submissionId]
        );

        console.log(
            `✅ Submission ${submissionId}: ${finalStatus} (${passedCount}/${results.length} passed)`
        );
    } catch (err) {
        // Mark submission as internal error
        await pool.query(
            `UPDATE submissions
       SET status = 'internal_error', finished_at = now()
       WHERE id = $1`,
            [submissionId]
        );
        console.error(`❌ Submission ${submissionId} failed:`, err.message);
    }
}

/**
 * Get a submission by ID (with test case results).
 */
async function getSubmissionById(id) {
    const subResult = await pool.query(
        `SELECT s.*, q.title as question_title
     FROM submissions s
     JOIN questions q ON q.id = s.question_id
     WHERE s.id = $1`,
        [id]
    );

    if (subResult.rowCount === 0) return null;

    const submission = subResult.rows[0];

    // Get test case results (only show non-hidden for non-admin)
    const tcResults = await pool.query(
        `SELECT test_case_index, status, actual_output,
            execution_time, memory_used, message
     FROM test_case_results
     WHERE submission_id = $1
     ORDER BY test_case_index`,
        [id]
    );

    return {
        ...submission,
        test_case_results: tcResults.rows,
    };
}

/**
 * Get all submissions for a question (paginated).
 */
async function getSubmissionsByQuestion(questionId, { page = 1, limit = 20 } = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const countResult = await pool.query(
        `SELECT COUNT(*) FROM submissions WHERE question_id = $1`,
        [questionId]
    );
    const totalCount = parseInt(countResult.rows[0].count);

    const result = await pool.query(
        `SELECT id, user_id, language, status,
            passed_test_cases, total_test_cases,
            execution_time, memory_used, created_at
     FROM submissions
     WHERE question_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
        [questionId, safeLimit, offset]
    );

    return {
        submissions: result.rows,
        pagination: {
            page: safePage,
            limit: safeLimit,
            totalCount,
            totalPages: Math.ceil(totalCount / safeLimit),
        },
    };
}

/**
 * Get all submissions by a user (paginated).
 */
async function getUserSubmissions(userId, { page = 1, limit = 20 } = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const countResult = await pool.query(
        `SELECT COUNT(*) FROM submissions WHERE user_id = $1`,
        [userId]
    );
    const totalCount = parseInt(countResult.rows[0].count);

    const result = await pool.query(
        `SELECT s.id, s.question_id, q.title as question_title,
            s.language, s.status,
            s.passed_test_cases, s.total_test_cases,
            s.execution_time, s.memory_used, s.created_at
     FROM submissions s
     JOIN questions q ON q.id = s.question_id
     WHERE s.user_id = $1
     ORDER BY s.created_at DESC
     LIMIT $2 OFFSET $3`,
        [userId, safeLimit, offset]
    );

    return {
        submissions: result.rows,
        pagination: {
            page: safePage,
            limit: safeLimit,
            totalCount,
            totalPages: Math.ceil(totalCount / safeLimit),
        },
    };
}

module.exports = {
    submitCode,
    getSubmissionById,
    getSubmissionsByQuestion,
    getUserSubmissions,
};

