/**
 * mcq-upload.controller.js
 *
 * Bulk upload MCQ questions via JSON or CSV file.
 * Only MCQ type is allowed — coding questions are blocked.
 * Requires: super_admin or admin role.
 *
 * Batch tracking: each upload creates a record in question_upload_batches
 * and links each question via questions.batch_id.
 */

const orgQuestionService = require("../services/org-question.service");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── CSV Parser ──────────────────────────────────
/**
 * Parse a CSV string into an array of MCQ objects.
 *
 * CSV Columns:
 *   title, subject, topic, difficulty, marks, negative_marks,
 *   option_a, option_b, option_c, option_d, option_e, option_f,
 *   correct_answer, explanation
 *
 * correct_answer can be: "A", "B", "C", "D", "A,C" (multiple), etc.
 */
function parseCsvToQuestions(csvText) {
    // Strip UTF-8 BOM (added by Excel/WPS when saving as CSV)
    const cleanText = csvText.replace(/^\uFEFF/, "");
    const lines = cleanText.split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2) throw new Error("CSV must have a header row and at least one data row");

    // Parse header — normalize 'negative' alias to 'negative_marks'
    const headers = lines[0].split(",").map(h => {
        const normalized = h.trim().toLowerCase();
        return normalized === "negative" ? "negative_marks" : normalized;
    });
    const requiredHeaders = ["title", "difficulty", "option_a", "option_b", "correct_answer"];
    for (const req of requiredHeaders) {
        if (!headers.includes(req)) {
            throw new Error(`Missing required CSV column: '${req}'`);
        }
    }

    const questions = [];
    for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        if (values.length === 0 || values.every(v => !v.trim())) continue; // skip empty rows

        const row = {};
        headers.forEach((h, idx) => { row[h] = (values[idx] || "").trim(); });

        // Build options array
        const optionLetters = ["a", "b", "c", "d", "e", "f"];
        const correctAnswers = row.correct_answer.toUpperCase().split(",").map(s => s.trim());
        const options = [];

        for (const letter of optionLetters) {
            const key = `option_${letter}`;
            if (row[key] && row[key].trim()) {
                options.push({
                    text: row[key].trim(),
                    is_correct: correctAnswers.includes(letter.toUpperCase()),
                });
            }
        }

        questions.push({
            title: row.title,
            subject: row.subject || null,
            topic: row.topic || null,
            difficulty: row.difficulty,
            marks: row.marks ? parseFloat(row.marks) : 1,
            negative_marks: row.negative_marks ? parseFloat(row.negative_marks) : 0,
            options,
            explanation: row.explanation || null,
        });
    }

    return questions;
}

/**
 * Parse a single CSV line, respecting quoted fields with commas inside.
 */
function parseCSVLine(line) {
    const result = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                current += '"';
                i++; // skip escaped quote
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

// ── Upload Handler ──────────────────────────────

/**
 * POST /api/org/questions/bulk-upload
 * Accepts JSON or CSV file upload.
 */
async function bulkUploadMcqs(req, res) {
    try {
        if (!req.orgPool) {
            return res.status(400).json({ message: "No organization context. Use an org subdomain." });
        }

        // ── Parse input ──
        let questions;

        if (req.file) {
            const fileContent = req.file.buffer.toString("utf-8");
            const fileName = (req.file.originalname || "").toLowerCase();

            if (fileName.endsWith(".csv") || req.file.mimetype === "text/csv") {
                // CSV file
                try {
                    questions = parseCsvToQuestions(fileContent);
                } catch (err) {
                    return res.status(400).json({ message: `CSV parse error: ${err.message}` });
                }
            } else {
                // JSON file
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

        // ── Create batch record ──
        const fileName = req.file ? (req.file.originalname || "upload") : "json-body";
        let batchId = null;
        try {
            const batchResult = await req.orgPool.query(
                `INSERT INTO question_upload_batches (uploaded_by, file_name, total_count)
                 VALUES ($1, $2, $3) RETURNING id`,
                [req.user.userId || req.user.uid, fileName, questions.length]
            );
            batchId = batchResult.rows[0].id;
        } catch (batchErr) {
            // Batch table might not exist yet (pre-migration) — continue without tracking
            console.warn("Batch tracking skipped (table may not exist):", batchErr.message);
        }

        // ── Load subjects for name → id resolution ──
        const subjectsResult = await req.orgPool.query(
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
        const VALID_DIFFICULTIES = ["easy", "medium", "hard"];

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

                const correctCount = q.options.filter(o => o.is_correct).length;
                if (correctCount === 0) {
                    throw new Error("At least one option must be marked as correct");
                }

                // ── Resolve subject (optional — skip if not found) ──
                let subjectId = null;
                if (q.subject || q.subject_name || q.subject_id) {
                    if (q.subject_id) {
                        subjectId = q.subject_id;
                    } else {
                        const subjectKey = (q.subject || q.subject_name).toLowerCase();
                        subjectId = subjectMap[subjectKey] || null;
                        // Don't error — just skip subject if not found
                    }
                }

                const created = await orgQuestionService.createQuestion(req.orgPool, {
                    type: "mcq",
                    title: q.title.trim(),
                    description: q.description || null,
                    difficulty: q.difficulty.toLowerCase(),
                    subject_id: subjectId,
                    topic: q.topic || null,
                    marks: q.marks || 1,
                    negative_marks: q.negative_marks || 0,
                    negative_marking_type: q.negative_marks ? "fixed" : "none",
                    tags: q.tags || [],
                    is_reusable: true,
                    allow_multiple_correct_answers: correctCount > 1,
                    explanation: q.explanation || null,
                    options: q.options.map(o => ({
                        text: o.text.trim(),
                        is_correct: o.is_correct || false,
                    })),
                    created_by: req.user.uid,
                    batch_id: batchId,
                });

                successCount++;
                results.push({ row: rowNum, status: "success", question_id: created.id, title: q.title });
            } catch (err) {
                failedCount++;
                results.push({ row: rowNum, status: "failed", title: q.title || `Row ${rowNum}`, error: err.message });
            }
        }

        // ── Update batch record ──
        if (batchId) {
            const errorsJson = results
                .filter(r => r.status === "failed")
                .map(r => ({ row: r.row, message: r.error }));

            try {
                await req.orgPool.query(
                    `UPDATE question_upload_batches
                     SET success_count = $1, skipped_count = 0, error_count = $2,
                         errors = $3, status = 'completed'
                     WHERE id = $4`,
                    [successCount, failedCount, JSON.stringify(errorsJson), batchId]
                );
            } catch (updateErr) {
                console.warn("Batch status update failed:", updateErr.message);
            }
        }

        return res.status(200).json({
            success: true,
            data: {
                batch_id: batchId,
                message: `Bulk upload complete: ${successCount} succeeded, ${failedCount} failed`,
                summary: { total: questions.length, success: successCount, failed: failedCount },
                results,
            },
        });
    } catch (err) {
        console.error("Bulk MCQ upload error:", err.message || err);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

/**
 * GET /api/org/questions/bulk-upload/sample
 * Returns a sample CSV file for MCQ bulk upload.
 */
async function downloadSampleMcqs(req, res) {
    const csv = `title,subject,topic,difficulty,marks,negative_marks,option_a,option_b,option_c,option_d,option_e,option_f,correct_answer,explanation
"What is the time complexity of binary search?",Computer Science,Searching,easy,1,0,"O(n)","O(log n)","O(n²)","O(1)",,,,B,"Binary search divides search space in half each time"
"Which data structure uses FIFO ordering?",Computer Science,Data Structures,easy,1,0,"Stack","Queue","Tree","Graph",,,,B,"Queue follows First In First Out ordering"
"What is the worst case of QuickSort?",Computer Science,Sorting,medium,2,0.5,"O(n log n)","O(n²)","O(n)","O(log n)",,,,B,"Occurs when pivot is always smallest or largest"
"Which is NOT a linear data structure?",Computer Science,Data Structures,easy,1,0,"Array","Linked List","Tree","Stack",,,,C,"Tree is a hierarchical non-linear data structure"
"What does SQL stand for?",Computer Science,Databases,easy,1,0,"Structured Query Language","Simple Query Language","Standard Question Language","Sequential Query Logic","System Query Logic","Server Query Language",E,"SQL = Structured Query Language"`;

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=sample_mcqs.csv");
    return res.status(200).send(csv);
}

// ── Batch CRUD ──────────────────────────────────

/**
 * GET /api/org/questions/batches
 */
async function listBatches(req, res) {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
        const offset = (page - 1) * limit;

        // Faculty only see their own batches; admin/super_admin can see all with ?all=true
        const role = req.user.orgRole || req.user.role;
        const showAll = req.query.all === "true" && ["admin", "super_admin"].includes(role);

        const countResult = await req.orgPool.query(
            showAll
                ? `SELECT COUNT(*) FROM question_upload_batches WHERE deleted_at IS NULL`
                : `SELECT COUNT(*) FROM question_upload_batches WHERE deleted_at IS NULL AND uploaded_by = $1`,
            showAll ? [] : [req.user.uid]
        );
        const total = parseInt(countResult.rows[0].count);

        const result = await req.orgPool.query(
            showAll
                ? `SELECT id, uploaded_by, file_name, total_count, success_count, skipped_count,
                          error_count, status, created_at
                   FROM question_upload_batches
                   WHERE deleted_at IS NULL
                   ORDER BY created_at DESC
                   LIMIT $1 OFFSET $2`
                : `SELECT id, uploaded_by, file_name, total_count, success_count, skipped_count,
                          error_count, status, created_at
                   FROM question_upload_batches
                   WHERE deleted_at IS NULL AND uploaded_by = $3
                   ORDER BY created_at DESC
                   LIMIT $1 OFFSET $2`,
            showAll ? [limit, offset] : [limit, offset, req.user.uid]
        );

        return res.status(200).json({
            success: true,
            data: {
                batches: result.rows,
                pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
            },
        });
    } catch (err) {
        console.error("List batches error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

/**
 * GET /api/org/questions/batches/:id
 */
async function getBatchById(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, error: "Invalid batch ID" });

        const batchResult = await req.orgPool.query(
            `SELECT * FROM question_upload_batches WHERE id = $1 AND deleted_at IS NULL`,
            [id]
        );

        if (batchResult.rowCount === 0) {
            return res.status(404).json({ success: false, error: "Batch not found" });
        }

        // Ownership check: faculty can only view their own batches
        const role = req.user.orgRole || req.user.role;
        const batch = batchResult.rows[0];
        if (batch.uploaded_by !== req.user.uid && !["admin", "super_admin"].includes(role)) {
            return res.status(403).json({ success: false, error: "Access denied" });
        }

        const questionsResult = await req.orgPool.query(
            `SELECT q.id, q.title, q.difficulty, q.topic, q.is_active, q.created_at,
                    s.display_name AS subject_name
             FROM questions q
             LEFT JOIN subjects s ON s.id = q.subject_id
             WHERE q.batch_id = $1
             ORDER BY q.created_at ASC`,
            [id]
        );

        return res.status(200).json({
            success: true,
            data: {
                batch: batchResult.rows[0],
                questions: questionsResult.rows,
            },
        });
    } catch (err) {
        console.error("Get batch error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

/**
 * DELETE /api/org/questions/batches/:id
 * Soft deletes batch + deactivates its questions.
 */
async function deleteBatch(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, error: "Invalid batch ID" });

        const client = await req.orgPool.connect();
        try {
            await client.query("BEGIN");

            const batchResult = await client.query(
                `UPDATE question_upload_batches SET deleted_at = now()
                 WHERE id = $1 AND deleted_at IS NULL
                 RETURNING id, file_name`,
                [id]
            );

            if (batchResult.rowCount === 0) {
                await client.query("ROLLBACK");
                return res.status(404).json({ success: false, error: "Batch not found" });
            }

            // Ownership check: faculty can only delete their own batches
            const role = req.user.orgRole || req.user.role;
            if (batchResult.rows[0].uploaded_by !== req.user.uid && !["admin", "super_admin"].includes(role)) {
                await client.query("ROLLBACK");
                return res.status(403).json({ success: false, error: "Access denied" });
            }

            // Safety check: block deletion if batch questions are in active/scheduled assessments
            const liveCheck = await client.query(
                `SELECT DISTINCT a.id, a.title, a.status
                 FROM assessment_questions aq
                 JOIN assessments a ON a.id = aq.assessment_id
                 WHERE aq.question_id IN (SELECT id FROM questions WHERE batch_id = $1)
                   AND a.status IN ('active', 'scheduled')
                   AND a.is_active = true`,
                [id]
            );

            if (liveCheck.rowCount > 0) {
                await client.query("ROLLBACK");
                const names = liveCheck.rows.map(r => `"${r.title}" (${r.status})`).join(", ");
                return res.status(409).json({
                    success: false,
                    error: `Cannot delete batch: questions are used in live assessments: ${names}`,
                    assessments: liveCheck.rows,
                });
            }

            const deactivated = await client.query(
                `UPDATE questions SET is_active = false, updated_at = now()
                 WHERE batch_id = $1 AND is_active = true`,
                [id]
            );

            await client.query("COMMIT");

            return res.status(200).json({
                success: true,
                data: {
                    message: "Batch deleted",
                    batch: batchResult.rows[0],
                    questions_deactivated: deactivated.rowCount,
                },
            });
        } catch (err) {
            await client.query("ROLLBACK");
            throw err;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error("Delete batch error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

module.exports = { bulkUploadMcqs, downloadSampleMcqs, listBatches, getBatchById, deleteBatch };
