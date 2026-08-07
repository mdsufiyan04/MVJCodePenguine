/**
 * assessment-student.routes.js
 *
 * Student-facing assessment actions.
 * These routes use inviteeAccessMiddleware (Tier 2 — soft gate) instead of
 * orgRoleMiddleware (Tier 1 — strict gate) so that:
 *
 *   ✅ Formally enrolled students (organization_members) can access their assessments
 *   ✅ Email-invited students (assessment_invitees) can access even before being
 *      formally enrolled — org membership is granted lazily at login via autoEnrollInOrg
 *   ✅ Anyone can access open-to-all assessments in this org
 *   ❌ Completely unrelated users are still blocked (403)
 *
 * Per-assessment access control (invited to THIS specific assessment?) is enforced
 * inside each service function — this middleware is a coarse org-level gate only.
 *
 * Registered in server.js BEFORE /api/org/assessments (admin routes) so that
 * these paths are matched first without requiring strict org membership.
 */

const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/auth.middleware");
const inviteeAccessMiddleware = require("../middleware/inviteeAccess.middleware");

// Assessment controller (student actions)
const {
    getMyAssessments,
    startAssessment,
    takeAssessment,
} = require("../controllers/assessment.controller");

// Assessment-taking controller (all in-progress actions)
const {
    saveAnswer,
    getAnswers,
    autosaveCode,
    getSavedCode,
    updateHeartbeat,
    getHeartbeat,
    logWarning,
    runCode,
    submitCode,
    submitAssessment,
} = require("../controllers/assessment-taking.controller");

// All student routes: JWT required + soft org access check
router.use(authMiddleware);
router.use(inviteeAccessMiddleware);

// ── Dashboard ─────────────────────────────────────────────────────────────
// Lists all assessments this student is invited to (or open-to-all)
router.get("/my", getMyAssessments);

// ── Assessment Lifecycle ──────────────────────────────────────────────────
// Start: generates shuffled question order, marks as in_progress
router.post("/:id/start", startAssessment);

// Take: serves questions in shuffled order (correct answers stripped)
router.get("/:id/take", takeAssessment);

// ── Answer Management ─────────────────────────────────────────────────────
router.post("/:id/answer", saveAnswer);
router.get("/:id/answers", getAnswers);

// ── Code Autosave ─────────────────────────────────────────────────────────
router.post("/:id/autosave-code", autosaveCode);
router.get("/:id/saved-code/:questionId", getSavedCode);

// ── Heartbeat (timer persistence across page refresh) ────────────────────
router.post("/:id/heartbeat", updateHeartbeat);
router.get("/:id/heartbeat", getHeartbeat);

// ── Proctoring ────────────────────────────────────────────────────────────
router.post("/:id/warning", logWarning);

// ── Code Execution ────────────────────────────────────────────────────────
router.post("/:id/run-code", runCode);
router.post("/:id/submit-code", submitCode);

// ── Final Submission ──────────────────────────────────────────────────────
router.post("/:id/submit", submitAssessment);

module.exports = router;
