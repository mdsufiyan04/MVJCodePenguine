const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    createSubject,
    getSubjects,
    getSubjectById,
    updateSubject,
    deactivateSubject,
} = require("../controllers/global-subject.controller");

// All global subject routes require authentication
router.use(authMiddleware);

// ── CRUD ─────────────────────────────────────
router.post("/", createSubject);
router.get("/", getSubjects);
router.get("/:id", getSubjectById);
router.put("/:id", updateSubject);
router.patch("/:id/deactivate", deactivateSubject);

module.exports = router;
