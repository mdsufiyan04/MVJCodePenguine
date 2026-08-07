const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    createQuestion,
    getQuestions,
    getQuestionById,
    updateQuestion,
    deactivateQuestion,
    activateQuestion,
} = require("../controllers/question.controller");

// All question routes require authentication
router.use(authMiddleware);

// ── CRUD Routes ─────────────────────────────────
router.post("/", createQuestion);
router.get("/", getQuestions);
router.get("/:id", getQuestionById);
router.put("/:id", updateQuestion);
router.patch("/:id/deactivate", deactivateQuestion);
router.patch("/:id/activate", activateQuestion);

module.exports = router;
