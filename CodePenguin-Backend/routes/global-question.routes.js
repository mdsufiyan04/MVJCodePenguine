const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const platformAdminMiddleware = require("../middleware/platformAdmin.middleware");
const multer = require("multer");

// Memory storage — screenshots go as buffer, converted to base64 in controller
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max for screenshots
    fileFilter: (_req, file, cb) => {
        if (file.mimetype.startsWith("image/")) cb(null, true);
        else cb(new Error("Only image files are supported for screenshot import"), false);
    },
});

const {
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
} = require("../controllers/global-question.controller");

// All routes require auth
router.use(authMiddleware);

// ── Public browse routes (any authenticated user — org admins/faculty) ──
// Hidden test cases + solution code stripped server-side.
router.get("/coding", getCodingQuestions);
router.get("/", getQuestions);
router.get("/:id", getQuestionById);
router.get("/bulk-upload/sample", downloadSampleMcqs);

// ── Platform Admin only — write + AI operations ──────────────────────
router.use(platformAdminMiddleware);

// AI Import: POST with JSON body { mode, content } or multipart with screenshot file
// Multer middleware converts file buffer → base64 inline before hitting the handler
router.post("/ai-import", upload.single("screenshot"), (req, res, next) => {
    // If a file was uploaded, convert it to base64 and inject into req.body
    if (req.file) {
        req.body.mode = "screenshot";
        req.body.content = req.file.buffer.toString("base64");
        req.body.mime_type = req.file.mimetype;
    }
    next();
}, aiImportQuestion);

// Validate: runs Judge0 + Gemini pipeline, returns ValidationReport (does NOT save)
router.post("/validate", validateQuestion);

// Auto-Fix: Gemini agent patches failing code (does NOT save — caller re-validates)
router.post("/auto-fix", autoFixQuestion);

// Validation logs: paginated history per admin
router.get("/validation-logs", getValidationLogs);

// Bulk MCQ upload
router.post("/bulk-upload", upload.single("file"), bulkUploadMcqs);

// Standard CRUD
router.post("/", createQuestion);
router.put("/:id", updateQuestion);
router.patch("/:id/deactivate", deactivateQuestion);
router.patch("/:id/activate", activateQuestion);

module.exports = router;
