/**
 * global-question.controller.js
 *
 * Platform admin handlers for the global unified question bank.
 * Reuses org-question.service.js with the global pool — same schema.
 *
 * IMPORTANT: Only Platform Admins can create/edit/delete questions here.
 * Coding questions live ONLY in the global bank. Orgs import read-only copies.
 */

const orgQuestionService = require("../services/org-question.service");
const globalPool = require("../config/db");
const aiImportService = require("../services/coding-question-ai-import.service");
const validatorService = require("../services/coding-question-validator.service");
const autoFixService = require("../services/coding-question-autofix.service");
const multer = require("multer");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_TYPES = [
    "mcq", "coding", "short_descriptive", "long_descriptive",
    "output_based", "debugging", "sql_query",
];

const VALID_DIFFICULTIES = ["easy", "medium", "hard"];

// Minimum number of test cases required for coding/output_based/debugging questions
const MIN_TEST_CASES = 2;
// Recommended minimum (shown as a warning in response metadata)
const RECOMMENDED_MIN_TEST_CASES = 10;

/**
 * POST /api/questions/bank
 */
async function createQuestion(req, res) {
    try {
        const { title, type, difficulty } = req.body;

        if (!title || !type || !difficulty) {
            return res.status(400).json({
                message: "Missing required fields: title, type, difficulty",
            });
        }

        if (!VALID_TYPES.includes(type)) {
            return res.status(400).json({
                message: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`,
            });
        }

        if (!VALID_DIFFICULTIES.includes(difficulty)) {
            return res.status(400).json({
                message: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
            });
        }

        // ── Type-specific validation ──
        if (type === "mcq") {
            if (!req.body.options || !Array.isArray(req.body.options) || req.body.options.length < 2) {
                return res.status(400).json({
                    message: "MCQ questions require an 'options' array with at least 2 items",
                });
            }
        }

        const CODE_TYPES = ["coding", "output_based", "debugging", "sql_query"];
        let testCaseWarning = null;

        if (CODE_TYPES.includes(type)) {
            const testCases = req.body.test_cases;
            if (!testCases || !Array.isArray(testCases) || testCases.length === 0) {
                return res.status(400).json({
                    message: "Coding questions require a 'test_cases' array with at least one test case",
                });
            }
            if (testCases.length < MIN_TEST_CASES) {
                return res.status(400).json({
                    message: `Coding questions require at least ${MIN_TEST_CASES} test cases`,
                });
            }
            // Validate each test case has required fields
            for (let i = 0; i < testCases.length; i++) {
                const tc = testCases[i];
                if (tc.expected_output === undefined || tc.expected_output === null) {
                    return res.status(400).json({
                        message: `Test case ${i + 1} is missing 'expected_output'`,
                    });
                }
            }
            if (testCases.length < RECOMMENDED_MIN_TEST_CASES) {
                testCaseWarning = `Only ${testCases.length} test case(s) provided. We recommend at least ${RECOMMENDED_MIN_TEST_CASES} for robust question coverage.`;
            }
        }

        const question = await orgQuestionService.createQuestion(globalPool, {
            ...req.body,
            created_by: req.user.userId,
        });

        const response = { message: "Question created", question };
        if (testCaseWarning) response.warning = testCaseWarning;
        return res.status(201).json(response);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Create global question error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/questions/bank
 * Query: type, difficulty, subjectId, topic, search, page, limit
 */
async function getQuestions(req, res) {
    try {
        const result = await orgQuestionService.getQuestions(globalPool, req.query);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get global questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/questions/bank/:id
 */
async function getQuestionById(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        const question = await orgQuestionService.getQuestionById(globalPool, id);
        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ question });
    } catch (err) {
        console.error("Get global question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/questions/bank/:id
 */
async function updateQuestion(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        if (req.body.type && !VALID_TYPES.includes(req.body.type)) {
            return res.status(400).json({
                message: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`,
            });
        }

        if (req.body.difficulty && !VALID_DIFFICULTIES.includes(req.body.difficulty)) {
            return res.status(400).json({
                message: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
            });
        }

        // Validate test_cases if updating coding question
        const CODE_TYPES = ["coding", "output_based", "debugging", "sql_query"];
        if (req.body.test_cases !== undefined || CODE_TYPES.includes(req.body.type)) {
            const testCases = req.body.test_cases;
            if (testCases !== undefined) {
                if (!Array.isArray(testCases) || testCases.length < MIN_TEST_CASES) {
                    return res.status(400).json({
                        message: `Coding questions require at least ${MIN_TEST_CASES} test cases`,
                    });
                }
                for (let i = 0; i < testCases.length; i++) {
                    if (testCases[i].expected_output === undefined || testCases[i].expected_output === null) {
                        return res.status(400).json({
                            message: `Test case ${i + 1} is missing 'expected_output'`,
                        });
                    }
                }
            }
        }

        const question = await orgQuestionService.updateQuestion(globalPool, id, req.body);
        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ message: "Question updated", question });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Update global question error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/questions/bank/:id/deactivate
 */
async function deactivateQuestion(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        const question = await orgQuestionService.deactivateQuestion(globalPool, id);
        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ message: "Question deactivated", question });
    } catch (err) {
        console.error("Deactivate global question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/questions/bank/:id/activate
 */
async function activateQuestion(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        const question = await orgQuestionService.activateQuestion(globalPool, id);
        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ message: "Question activated", question });
    } catch (err) {
        console.error("Activate global question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/questions/bank/bulk-upload
 * Accepts JSON or CSV file upload for bulk MCQ creation (global context).
 * Optional body field: subjectId — applies to ALL questions in the upload.
 */
async function bulkUploadMcqs(req, res) {
    try {
        // ── Parse input ──
        let questions;

        if (req.file) {
            const fileContent = req.file.buffer.toString("utf-8");
            const fileName = (req.file.originalname || "").toLowerCase();

            if (fileName.endsWith(".csv") || req.file.mimetype === "text/csv") {
                try {
                    questions = parseCsvToQuestions(fileContent);
                } catch (err) {
                    return res.status(400).json({ message: `CSV parse error: ${err.message}` });
                }
            } else {
                try {
                    questions = JSON.parse(fileContent);
                } catch {
                    return res.status(400).json({ message: "Invalid file. Must be a JSON array or CSV file." });
                }
            }
        } else if (req.body && Array.isArray(req.body)) {
            questions = req.body;
        } else if (req.body && req.body.questions && Array.isArray(req.body.questions)) {
            questions = req.body.questions;
        } else {
            return res.status(400).json({
                message: "Upload a .csv or .json file, or send JSON body with { questions: [...] }",
            });
        }

        if (!Array.isArray(questions) || questions.length === 0) {
            return res.status(400).json({ message: "No valid questions found in upload." });
        }

        if (questions.length > 500) {
            return res.status(400).json({ message: "Maximum 500 questions per upload." });
        }

        // ── Subject resolution ──
        // subjectId can come from multipart form field or parsed from the JSON body wrapper
        const overrideSubjectId = req.body?.subjectId || null;

        // Also build a name→id map for CSV subject column
        const subjectsResult = await globalPool.query(
            `SELECT id, name, display_name FROM subjects WHERE is_active = true`
        );
        const subjectMap = {};
        for (const s of subjectsResult.rows) {
            subjectMap[s.name.toLowerCase()] = s.id;
            subjectMap[s.display_name.toLowerCase()] = s.id;
        }

        // ── Process each question ──
        const results = [];
        let successCount = 0;
        let failedCount = 0;

        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            const rowNum = i + 1;

            try {
                if (!q.title || !q.title.trim()) {
                    throw new Error("Missing 'title'");
                }
                if (!q.difficulty || !VALID_DIFFICULTIES.includes(q.difficulty.toLowerCase())) {
                    throw new Error(`Invalid difficulty '${q.difficulty}'. Must be: easy, medium, hard`);
                }
                if (!q.options || !Array.isArray(q.options) || q.options.length < 2) {
                    throw new Error("Must have at least 2 options");
                }
                if (q.options.length > 6) {
                    throw new Error("Maximum 6 options allowed");
                }

                for (let j = 0; j < q.options.length; j++) {
                    if (!q.options[j].text || !q.options[j].text.trim()) {
                        throw new Error(`Option ${j + 1} is missing text`);
                    }
                }

                const correctCount = q.options.filter(o => o.isCorrect).length;
                if (correctCount === 0) {
                    throw new Error("At least one option must be marked as correct");
                }

                // Resolve subject: override > per-row subjectId > per-row name lookup
                let subjectId = overrideSubjectId;
                if (!subjectId) {
                    if (q.subjectId) {
                        subjectId = q.subjectId;
                    } else if (q.subject || q.subjectName) {
                        const key = (q.subject || q.subjectName).toLowerCase();
                        subjectId = subjectMap[key] || null;
                    }
                }

                const created = await orgQuestionService.createQuestion(globalPool, {
                    type: "mcq",
                    title: q.title.trim(),
                    description: q.description || null,
                    difficulty: q.difficulty.toLowerCase(),
                    subjectId,
                    topic: q.topic || null,
                    marks: q.marks || 1,
                    negativeMarks: q.negativeMarks || 0,
                    negativeMarkingType: q.negativeMarks ? "fixed" : "none",
                    tags: q.tags || [],
                    isReusable: true,
                    allowMultipleCorrectAnswers: correctCount > 1,
                    explanation: q.explanation || null,
                    options: q.options.map(o => ({
                        text: o.text.trim(),
                        isCorrect: o.isCorrect || false,
                    })),
                    created_by: req.user.userId,
                });

                successCount++;
                results.push({ row: rowNum, status: "success", questionId: created.id, title: q.title });
            } catch (err) {
                failedCount++;
                results.push({ row: rowNum, status: "failed", title: q.title || `Row ${rowNum}`, error: err.message });
            }
        }

        return res.status(200).json({
            message: `Bulk upload complete: ${successCount} succeeded, ${failedCount} failed`,
            summary: { total: questions.length, success: successCount, failed: failedCount },
            results,
        });
    } catch (err) {
        console.error("Global bulk MCQ upload error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * Parse a CSV string into an array of MCQ objects.
 * Same format as org bulk upload.
 */
function parseCsvToQuestions(csvText) {
    const lines = csvText.split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2) throw new Error("CSV must have a header row and at least one data row");

    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
    const requiredHeaders = ["title", "difficulty", "option_a", "option_b", "correct_answer"];
    for (const req of requiredHeaders) {
        if (!headers.includes(req)) {
            throw new Error(`Missing required CSV column: '${req}'`);
        }
    }

    const questions = [];
    for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        if (values.length === 0 || values.every(v => !v.trim())) continue;

        const row = {};
        headers.forEach((h, idx) => { row[h] = (values[idx] || "").trim(); });

        const optionLetters = ["a", "b", "c", "d", "e", "f"];
        const correctAnswers = row.correct_answer.toUpperCase().split(",").map(s => s.trim());
        const options = [];

        for (const letter of optionLetters) {
            const key = `option_${letter}`;
            if (row[key] && row[key].trim()) {
                options.push({
                    text: row[key].trim(),
                    isCorrect: correctAnswers.includes(letter.toUpperCase()),
                });
            }
        }

        questions.push({
            title: row.title,
            subject: row.subject || null,
            topic: row.topic || null,
            difficulty: row.difficulty,
            marks: row.marks ? parseFloat(row.marks) : 1,
            negativeMarks: row.negative_marks ? parseFloat(row.negative_marks) : 0,
            options,
            explanation: row.explanation || null,
        });
    }

    return questions;
}

function parseCSVLine(line) {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === "," && !inQuotes) {
            result.push(current);
            current = "";
        } else {
            current += char;
        }
    }
    result.push(current);
    return result;
}

/**
 * GET /api/questions/bank/bulk-upload/sample
 */
async function downloadSampleMcqs(req, res) {
    const csv = `title,subject,topic,difficulty,marks,negative_marks,option_a,option_b,option_c,option_d,option_e,option_f,correct_answer,explanation
"What is the time complexity of binary search?",Computer Science,Searching,easy,1,0,"O(n)","O(log n)","O(n²)","O(1)",,,,B,"Binary search divides search space in half each time"
"Which data structure uses FIFO ordering?",Computer Science,Data Structures,easy,1,0,"Stack","Queue","Tree","Graph",,,,B,"Queue follows First In First Out ordering"
"What is the worst case of QuickSort?",Computer Science,Sorting,medium,2,0.5,"O(n log n)","O(n²)","O(n)","O(log n)",,,,B,"Occurs when pivot is always smallest or largest"`;

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=sample_mcqs.csv");
    return res.status(200).send(csv);
}

/**
 * GET /api/questions/bank/coding
 * Public-ish — returns coding questions browsable by org admins/faculty.
 * Hidden test cases are EXCLUDED from the response (security).
 */
async function getCodingQuestions(req, res) {
    try {
        const result = await orgQuestionService.getQuestions(globalPool, {
            ...req.query,
            type: "coding",
        });

        // Enrich each question with code details (but strip hidden test cases)
        const enriched = await Promise.all(result.questions.map(async (q) => {
            const codeResult = await globalPool.query(
                `SELECT language_templates, expected_output, test_cases,
                        hints, cpu_time_limit, memory_limit, constraints,
                        input_format, output_format
                 FROM question_code_details WHERE question_id = $1`,
                [q.id]
            );
            const codeDetails = codeResult.rows[0] || null;
            if (codeDetails && Array.isArray(codeDetails.test_cases)) {
                // Only expose visible test cases to org browsers
                codeDetails.visible_test_cases = codeDetails.test_cases.filter(tc => !tc.is_hidden);
                codeDetails.total_test_cases = codeDetails.test_cases.length;
                codeDetails.hidden_test_cases_count = codeDetails.test_cases.filter(tc => tc.is_hidden).length;
                delete codeDetails.test_cases; // Don't leak hidden answers
            }
            if (codeDetails && codeDetails.language_templates) {
                codeDetails.supported_languages = Object.keys(codeDetails.language_templates);
            }
            return { ...q, codeDetails };
        }));

        return res.status(200).json({ ...result, questions: enriched });
    } catch (err) {
        console.error("Get global coding questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/questions/bank/ai-import
 *
 * Platform admin provides a screenshot (base64) or URL to an existing coding
 * problem. Gemini extracts, rephrases, and generates all templates + solutions.
 * Returns pre-filled question data — does NOT save to DB.
 *
 * Body: { mode: "screenshot" | "url" | "text", content: string, mime_type?: string }
 */
async function aiImportQuestion(req, res) {
    try {
        const { mode, content, mime_type } = req.body;

        if (!mode || !content) {
            return res.status(400).json({
                message: "'mode' (screenshot|url|text) and 'content' are required",
            });
        }

        let result;
        if (mode === "screenshot") {
            // content = base64-encoded image (without the data:image/... prefix)
            result = await aiImportService.importFromScreenshot(
                content,
                mime_type || "image/png"
            );
        } else if (mode === "url") {
            result = await aiImportService.importFromUrl(content);
        } else if (mode === "text") {
            result = await aiImportService.importFromText(content);
        } else {
            return res.status(400).json({
                message: "Invalid mode. Must be: screenshot | url | text",
            });
        }

        return res.status(200).json({
            message: "Question extracted and rephrased successfully. Review and validate before saving.",
            question: result,
        });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("AI import error:", err.message || err);
        return res.status(500).json({ message: err.message || "AI import failed" });
    }
}

/**
 * POST /api/questions/bank/validate
 *
 * Run the full validation pipeline against a question payload.
 * Does NOT save anything — returns a ValidationReport.
 * Frontend uses can_save flag to gate the final Save action.
 *
 * Body: full question payload including language_templates + solution_code_per_lang + test_cases
 */
async function validateQuestion(req, res) {
    try {
        const { title, description, test_cases, language_templates, solution_code_per_lang } = req.body;

        if (!title) {
            return res.status(400).json({ message: "'title' is required for validation" });
        }
        if (!test_cases || !Array.isArray(test_cases) || test_cases.length < 2) {
            return res.status(400).json({ message: "At least 2 test cases are required for validation" });
        }

        const report = await validatorService.validateCodingQuestion({
            title,
            description,
            test_cases,
            language_templates,
            solution_code_per_lang,
        });

        return res.status(200).json(report);
    } catch (err) {
        console.error("Validate question error:", err.message || err);
        return res.status(500).json({ message: err.message || "Validation failed" });
    }
}

/**
 * POST /api/questions/bank/auto-fix
 * Body: { question, validationReport, attemptNumber }
 *
 * Calls the Gemini auto-fix agent to patch failing code.
 * Does NOT run validation — caller must re-run /validate afterward.
 * Saves an auto-fix log entry to validation_logs.
 */
async function autoFixQuestion(req, res) {
    try {
        const { question, validationReport, attemptNumber = 1 } = req.body;

        if (!question || !validationReport) {
            return res.status(400).json({ message: "question and validationReport are required" });
        }
        if (attemptNumber > 3) {
            return res.status(400).json({ message: "Maximum 3 auto-fix attempts allowed" });
        }

        const { patchedQuestion, fixSummary, fixDetails } = await autoFixService.autoFixQuestion(
            question,
            validationReport,
            attemptNumber
        );

        // Log this auto-fix attempt
        try {
            await globalPool.query(
                `INSERT INTO validation_logs
                 (user_id, overall_status, can_save, syntax_checks, solution_checks,
                  edge_case_checks, copyright_check, auto_fix_applied, retry_count,
                  fix_details, question_snapshot, error_summary)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9, $10, $11)`,
                [
                    req.user.userId,
                    validationReport.overall_status || "needs_fix",
                    false,
                    JSON.stringify(validationReport.syntax_checks || {}),
                    JSON.stringify(validationReport.solution_checks || {}),
                    JSON.stringify(validationReport.edge_case_checks || {}),
                    JSON.stringify(validationReport.copyright_check || {}),
                    attemptNumber,
                    JSON.stringify([fixDetails]),
                    JSON.stringify(question),
                    validationReport.summary || null,
                ]
            );
        } catch (logErr) {
            console.warn("Failed to write auto-fix log:", logErr.message);
        }

        return res.status(200).json({
            patchedQuestion,
            fixSummary,
            fixDetails,
            message: `Auto-fix attempt ${attemptNumber} applied — re-run validation to check.`,
        });
    } catch (err) {
        console.error("Auto-fix error:", err.message || err);
        return res.status(500).json({ message: err.message || "Auto-fix failed" });
    }
}

/**
 * GET /api/questions/bank/validation-logs
 * Query: page, limit, questionId
 *
 * Returns paginated validation log history for platform admins.
 */
async function getValidationLogs(req, res) {
    try {
        const { page = 1, limit = 20, questionId } = req.query;
        const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
        const safePage  = Math.max(parseInt(page) || 1, 1);
        const offset    = (safePage - 1) * safeLimit;

        let where = "";
        const params = [];

        if (questionId && UUID_REGEX.test(questionId)) {
            params.push(questionId);
            where = `WHERE vl.question_id = $${params.length}`;
        }

        params.push(safeLimit, offset);

        const result = await globalPool.query(
            `SELECT
                vl.id,
                vl.question_id,
                vl.overall_status,
                vl.can_save,
                vl.auto_fix_applied,
                vl.retry_count,
                vl.fix_details,
                vl.error_summary,
                vl.syntax_checks,
                vl.solution_checks,
                vl.edge_case_checks,
                vl.copyright_check,
                vl.created_at,
                u.name AS user_name,
                u.email AS user_email,
                q.title AS question_title
             FROM validation_logs vl
             LEFT JOIN users u ON u.id = vl.user_id
             LEFT JOIN questions q ON q.id = vl.question_id
             ${where}
             ORDER BY vl.created_at DESC
             LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params
        );

        const countParams = questionId && UUID_REGEX.test(questionId) ? [questionId] : [];
        const countResult = await globalPool.query(
            `SELECT COUNT(*) FROM validation_logs ${questionId ? "WHERE question_id = $1" : ""}`,
            countParams
        );

        return res.status(200).json({
            logs: result.rows,
            pagination: {
                page: safePage,
                limit: safeLimit,
                total: parseInt(countResult.rows[0].count),
                totalPages: Math.ceil(parseInt(countResult.rows[0].count) / safeLimit),
            },
        });
    } catch (err) {
        console.error("Get validation logs error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createQuestion,
    getQuestions,
    getQuestionById,
    updateQuestion,
    deactivateQuestion,
    activateQuestion,
    bulkUploadMcqs,
    downloadSampleMcqs,
    getCodingQuestions,
    aiImportQuestion,
    validateQuestion,
    autoFixQuestion,
    getValidationLogs,
};
