const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    submitCode,
    getSubmission,
    getQuestionSubmissions,
    getMySubmissions,
    getSupportedLanguages,
} = require("../controllers/submission.controller");

// All submission routes require authentication
router.use(authMiddleware);

// ── Routes ──────────────────────────────────────
router.get("/languages", getSupportedLanguages);    // List supported languages
router.get("/me", getMySubmissions);                 // My submission history
router.post("/", submitCode);                        // Submit code
router.get("/question/:questionId", getQuestionSubmissions); // Submissions for a question
router.get("/:id", getSubmission);                   // Get single submission result

module.exports = router;
