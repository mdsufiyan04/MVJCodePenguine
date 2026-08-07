/**
 * global-assessment-taking.controller.js
 *
 * GLOBAL route handlers for the student assessment-taking lifecycle.
 * Uses globalPool and the "assessment_submissions" table.
 */

const takingService = require("../services/assessment-taking.service");
const globalPool = require("../config/db");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Global DB config — submissions table is called "assessment_submissions" */
const GLOBAL_CFG = { submissionsTable: "assessment_submissions" };

// ── ANSWER SAVE / RETRIEVE ──────────────────

/** POST /api/assessments/:id/answer */
async function saveAnswer(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, answer } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (answer === undefined || answer === null) return res.status(400).json({ message: "answer is required" });

        const result = await takingService.saveAnswer(globalPool, { assessmentId: id, userId: req.user.userId, questionId, answer }, GLOBAL_CFG);
        return res.status(200).json({ message: "Answer saved", submission: result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global saveAnswer error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/assessments/:id/answers */
async function getAnswers(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const answers = await takingService.getSavedAnswers(globalPool, id, req.user.userId, GLOBAL_CFG);
        return res.status(200).json({ answers });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global getAnswers error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── CODE AUTOSAVE ───────────────────────────

/** POST /api/assessments/:id/autosave-code */
async function autosaveCode(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, language, code } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (!language) return res.status(400).json({ message: "language is required" });
        if (code === undefined) return res.status(400).json({ message: "code is required" });

        const result = await takingService.autosaveCode(globalPool, { assessmentId: id, userId: req.user.userId, questionId, language, code });
        return res.status(200).json({ message: "Code draft saved", draft: result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global autosaveCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/assessments/:id/saved-code/:questionId */
async function getSavedCode(req, res) {
    try {
        const { id, questionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Invalid ID" });

        const draft = await takingService.getSavedCode(globalPool, { assessmentId: id, userId: req.user.userId, questionId, language: req.query.language || null });
        return res.status(200).json({ draft: draft || null });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global getSavedCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── HEARTBEAT ───────────────────────────────

/** POST /api/assessments/:id/heartbeat */
async function updateHeartbeat(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        let { remainingTime } = req.body;

        // If frontend doesn't send remainingTime, calculate from DB
        if (remainingTime === undefined || typeof remainingTime !== "number") {
            // Get from existing heartbeat or compute from assessment duration & start time
            const existing = await globalPool.query(
                `SELECT ai.started_at, a.duration_minutes,
                        (SELECT remaining_time FROM assessment_heartbeats WHERE assessment_id = $1 AND student_id = $2) AS last_remaining
                 FROM assessment_invitees ai
                 JOIN assessments a ON a.id = ai.assessment_id
                 WHERE ai.assessment_id = $1 AND ai.user_id = $2`,
                [id, req.user.userId]
            );

            if (existing.rowCount > 0) {
                const row = existing.rows[0];
                if (row.last_remaining !== null && row.last_remaining !== undefined) {
                    remainingTime = row.last_remaining;
                } else if (row.started_at && row.duration_minutes) {
                    const elapsed = Math.floor((Date.now() - new Date(row.started_at).getTime()) / 1000);
                    remainingTime = Math.max(0, row.duration_minutes * 60 - elapsed);
                } else {
                    remainingTime = (row.duration_minutes || 60) * 60;
                }
            } else {
                remainingTime = 3600; // fallback 1 hour
            }
        }

        const result = await takingService.updateHeartbeat(globalPool, { assessmentId: id, userId: req.user.userId, remainingTime });
        return res.status(200).json({ message: "Heartbeat updated", heartbeat: result, remainingTime });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global updateHeartbeat error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/assessments/:id/heartbeat */
async function getHeartbeat(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const heartbeat = await takingService.getHeartbeat(globalPool, id, req.user.userId);
        return res.status(200).json(heartbeat);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global getHeartbeat error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── PROCTORING ──────────────────────────────

/** POST /api/assessments/:id/warning */
async function logWarning(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { type, message } = req.body;
        if (!type) return res.status(400).json({ message: "type is required" });

        const result = await takingService.logWarning(globalPool, { assessmentId: id, userId: req.user.userId, type, message });
        return res.status(201).json(result);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global logWarning error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/assessments/:id/warnings */
async function getWarnings(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const studentId = req.query.studentId || req.user.userId;
        if (!UUID_REGEX.test(studentId)) return res.status(400).json({ message: "Invalid studentId" });

        const warnings = await takingService.getWarnings(globalPool, id, studentId);
        return res.status(200).json({ warnings });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global getWarnings error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── CODE EXECUTION ──────────────────────────

/** POST /api/assessments/:id/run-code */
async function runCode(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, code, language } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (!code) return res.status(400).json({ message: "code is required" });
        if (!language) return res.status(400).json({ message: "language is required" });

        const result = await takingService.runCode(globalPool, { assessmentId: id, userId: req.user.userId, questionId, code, language, runAll: false });
        return res.status(200).json(result);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global runCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** POST /api/assessments/:id/submit-code */
async function submitCode(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, code, language } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (!code) return res.status(400).json({ message: "code is required" });
        if (!language) return res.status(400).json({ message: "language is required" });

        const result = await takingService.submitCodeQuestion(globalPool, { assessmentId: id, userId: req.user.userId, questionId, code, language }, GLOBAL_CFG);
        return res.status(200).json({ message: "Code submitted and evaluated", ...result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global submitCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── FINAL SUBMISSION ────────────────────────

/** POST /api/assessments/:id/submit */
async function submitAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const result = await takingService.submitAssessment(globalPool, { assessmentId: id, userId: req.user.userId }, GLOBAL_CFG);
        return res.status(200).json({ message: "Assessment submitted successfully", result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("global submitAssessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    saveAnswer,
    getAnswers,
    autosaveCode,
    getSavedCode,
    updateHeartbeat,
    getHeartbeat,
    logWarning,
    getWarnings,
    runCode,
    submitCode,
    submitAssessment,
};
