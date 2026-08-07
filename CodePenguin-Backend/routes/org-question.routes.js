/**
 * org-question.routes.js
 *
 * Org-scoped question bank endpoints.
 * Role access:
 *   Super Admin → Create MCQ, Edit MCQ, Delete MCQ (soft), View all
 *   Admin       → Create MCQ, Edit MCQ, View all
 *   Student     → View only
 *
 * Coding questions can ONLY be created by Platform Admin (global routes).
 * This is enforced in the controller, not just the frontend.
 */

const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const multer = require("multer");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const {
    createQuestion,
    getQuestions,
    getQuestionById,
    updateQuestion,
    deleteQuestion,
    deactivateQuestion,
    activateQuestion,
    importGlobalCodingQuestion,
} = require("../controllers/org-question.controller");
const { bulkUploadMcqs, downloadSampleMcqs, listBatches, getBatchById, deleteBatch } = require("../controllers/mcq-upload.controller");

// All org question routes require auth + org membership
router.use(authMiddleware);
router.use(orgRoleMiddleware);

// ── Bulk Upload (must be BEFORE /:id routes) ─
router.post("/bulk-upload", requireRole("super_admin", "admin", "faculty"), upload.single("file"), bulkUploadMcqs);
router.get("/bulk-upload/sample", requireRole("super_admin", "admin", "faculty"), downloadSampleMcqs);

// ── Batch CRUD ───────────────────────────────
router.get("/batches", requireRole("super_admin", "admin", "faculty"), listBatches);
router.get("/batches/:id", requireRole("super_admin", "admin", "faculty"), getBatchById);
router.delete("/batches/:id", requireRole("super_admin"), deleteBatch);

// ── CRUD ─────────────────────────────────────
router.post("/", requireRole("super_admin", "admin", "faculty"), createQuestion);
router.get("/", requireRole("super_admin", "admin", "faculty", "student"), getQuestions);
router.get("/:id", requireRole("super_admin", "admin", "faculty", "student"), getQuestionById);
router.put("/:id", requireRole("super_admin", "admin", "faculty"), updateQuestion);

// ── Import Coding Question from Global Bank ───
// Org admin/faculty select a global coding question; backend creates a local read-only copy.
router.post("/import-global", requireRole("super_admin", "admin", "faculty"), importGlobalCodingQuestion);

// ── Delete (super_admin only, soft delete) ───
router.delete("/:id", requireRole("super_admin"), deleteQuestion);

// ── Activate / Deactivate (super_admin only) ─
router.patch("/:id/deactivate", requireRole("super_admin"), deactivateQuestion);
router.patch("/:id/activate", requireRole("super_admin"), activateQuestion);

module.exports = router;
