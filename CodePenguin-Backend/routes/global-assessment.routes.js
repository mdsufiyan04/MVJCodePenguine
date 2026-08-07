const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    createAssessment,
    getAssessments,
    getAssessmentById,
    updateAssessment,
    publishAssessment,
    archiveAssessment,
    restoreAssessment,
    inviteToAssessment,
    removeInvitee,
    getInvitees,
    addSection,
    getSections,
    updateSection,
    deleteSection,
    addAssessmentQuestions,
    getAssessmentQuestions,
    updateAssessmentQuestion,
    removeAssessmentQuestion,
    startAssessment,
    getMyAssessments,
    takeAssessment,
} = require("../controllers/global-assessment.controller");

// All routes require authentication
router.use(authMiddleware);

// ── Student routes (must come BEFORE /:id) ──
router.get("/my", getMyAssessments);

// ── CRUD ─────────────────────────────────────
router.post("/", createAssessment);
router.get("/", getAssessments);
router.get("/:id", getAssessmentById);
router.put("/:id", updateAssessment);

// ── Lifecycle ────────────────────────────────
router.patch("/:id/publish", publishAssessment);
router.patch("/:id/archive", archiveAssessment);
router.patch("/:id/restore", restoreAssessment);

// ── Sections ─────────────────────────────────
router.post("/:id/sections", addSection);
router.get("/:id/sections", getSections);
router.put("/:id/sections/:sectionId", updateSection);
router.delete("/:id/sections/:sectionId", deleteSection);

// ── Questions ────────────────────────────────
router.post("/:id/questions", addAssessmentQuestions);
router.get("/:id/questions", getAssessmentQuestions);
router.put("/:id/questions/:questionId", updateAssessmentQuestion);
router.delete("/:id/questions/:questionId", removeAssessmentQuestion);

// ── Invitees ─────────────────────────────────
router.post("/:id/invite", inviteToAssessment);
router.get("/:id/invitees", getInvitees);
router.delete("/:id/invitees", removeInvitee);

// ── Student Action ───────────────────────────
router.post("/:id/start", startAssessment);
router.get("/:id/take", takeAssessment);

// ── Assessment Taking (student lifecycle) ────
const {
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
} = require("../controllers/global-assessment-taking.controller");

// Answers
router.post("/:id/answer", saveAnswer);
router.get("/:id/answers", getAnswers);

// Code autosave
router.post("/:id/autosave-code", autosaveCode);
router.get("/:id/saved-code/:questionId", getSavedCode);

// Heartbeat (timer persistence)
router.post("/:id/heartbeat", updateHeartbeat);
router.get("/:id/heartbeat", getHeartbeat);

// Proctoring
router.post("/:id/warning", logWarning);
router.get("/:id/warnings", getWarnings);

// Code execution
router.post("/:id/run-code", runCode);
router.post("/:id/submit-code", submitCode);

// Final submission
router.post("/:id/submit", submitAssessment);

module.exports = router;
