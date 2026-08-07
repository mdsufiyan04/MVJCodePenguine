/**
 * assessment-taking.controller.js
 *
 * ORG-SCOPED route handlers for the student assessment-taking lifecycle.
 * Uses req.orgPool and the "submissions" table.
 */

const takingService = require("../services/assessment-taking.service");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Org DB config — submissions table is called "submissions" */
const ORG_CFG = { submissionsTable: "submissions" };

function requireOrgPool(req, res) {
    if (!req.orgPool) {
        res.status(400).json({ message: "Organization database not provisioned" });
        return false;
    }
    return true;
}

// ── ANSWER SAVE / RETRIEVE ──────────────────

/** POST /api/org/assessments/:id/answer */
async function saveAnswer(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, answer } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (answer === undefined || answer === null) return res.status(400).json({ message: "answer is required" });

        const result = await takingService.saveAnswer(req.orgPool, { assessmentId: id, userId: req.user.uid, userEmail: req.user.email, questionId, answer }, ORG_CFG);
        return res.status(200).json({ message: "Answer saved", submission: result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("saveAnswer error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/org/assessments/:id/answers */
async function getAnswers(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const answers = await takingService.getSavedAnswers(req.orgPool, id, req.user.uid, ORG_CFG, req.user.email);
        return res.status(200).json({ answers });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("getAnswers error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── CODE AUTOSAVE ───────────────────────────

/** POST /api/org/assessments/:id/autosave-code */
async function autosaveCode(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, language, code } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (!language) return res.status(400).json({ message: "language is required" });
        if (code === undefined) return res.status(400).json({ message: "code is required" });

        const result = await takingService.autosaveCode(req.orgPool, { assessmentId: id, userId: req.user.uid, userEmail: req.user.email, questionId, language, code });
        return res.status(200).json({ message: "Code draft saved", draft: result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("autosaveCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/org/assessments/:id/saved-code/:questionId */
async function getSavedCode(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id, questionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Invalid ID" });

        const draft = await takingService.getSavedCode(req.orgPool, { assessmentId: id, userId: req.user.uid, questionId, language: req.query.language || null });
        return res.status(200).json({ draft: draft || null });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("getSavedCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── HEARTBEAT ───────────────────────────────

/** POST /api/org/assessments/:id/heartbeat */
async function updateHeartbeat(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { remainingTime } = req.body;
        if (remainingTime === undefined || typeof remainingTime !== "number") return res.status(400).json({ message: "remainingTime (number) is required" });

        const result = await takingService.updateHeartbeat(req.orgPool, { assessmentId: id, userId: req.user.uid, userEmail: req.user.email, remainingTime });
        return res.status(200).json({ message: "Heartbeat updated", heartbeat: result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("updateHeartbeat error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/org/assessments/:id/heartbeat */
async function getHeartbeat(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const heartbeat = await takingService.getHeartbeat(req.orgPool, id, req.user.uid);
        return res.status(200).json(heartbeat);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("getHeartbeat error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── PROCTORING ──────────────────────────────

/** POST /api/org/assessments/:id/warning */
async function logWarning(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { type, message } = req.body;
        if (!type) return res.status(400).json({ message: "type is required" });

        const result = await takingService.logWarning(req.orgPool, { assessmentId: id, userId: req.user.uid, type, message });
        return res.status(201).json(result);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("logWarning error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** GET /api/org/assessments/:id/warnings */
async function getWarnings(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const studentId = req.query.studentId || req.user.uid;
        if (!UUID_REGEX.test(studentId)) return res.status(400).json({ message: "Invalid studentId" });

        const warnings = await takingService.getWarnings(req.orgPool, id, studentId);
        return res.status(200).json({ warnings });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("getWarnings error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── CODE EXECUTION ──────────────────────────

/** POST /api/org/assessments/:id/run-code */
async function runCode(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, code, language } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (!code) return res.status(400).json({ message: "code is required" });
        if (!language) return res.status(400).json({ message: "language is required" });

        const result = await takingService.runCode(req.orgPool, { assessmentId: id, userId: req.user.uid, userEmail: req.user.email, questionId, code, language, runAll: false });
        return res.status(200).json(result);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("runCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/** POST /api/org/assessments/:id/submit-code */
async function submitCode(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questionId, code, language } = req.body;
        if (!questionId || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Valid questionId is required" });
        if (!code) return res.status(400).json({ message: "code is required" });
        if (!language) return res.status(400).json({ message: "language is required" });

        const result = await takingService.submitCodeQuestion(req.orgPool, { assessmentId: id, userId: req.user.uid, userEmail: req.user.email, questionId, code, language }, ORG_CFG);
        return res.status(200).json({ message: "Code submitted and evaluated", ...result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("submitCode error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── FINAL SUBMISSION ────────────────────────

/** POST /api/org/assessments/:id/submit */
async function submitAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const result = await takingService.submitAssessment(req.orgPool, { assessmentId: id, userId: req.user.uid, userEmail: req.user.email }, ORG_CFG);
        return res.status(200).json({ message: "Assessment submitted successfully", result });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("submitAssessment error:", err.message);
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
