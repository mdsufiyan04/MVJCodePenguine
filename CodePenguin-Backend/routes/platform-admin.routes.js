/**
 * platform-admin.routes.js
 *
 * All routes here require: authMiddleware + platformAdminMiddleware
 * These are the routes for the CodePenguin internal team portal.
 *
 * Mounted at: /api/platform-admin
 */

const express = require("express");
const multer = require("multer");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const platformAdminMiddleware = require("../middleware/platformAdmin.middleware");
const platformAdminController = require("../controllers/platform-admin.controller");

// multer — memory storage (buffer goes directly to Cloudinary, no disk write)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
    fileFilter: (_req, file, cb) => {
        if (file.mimetype.startsWith("image/")) cb(null, true);
        else cb(new Error("Only image files are allowed"), false);
    },
});

// Apply auth + platform admin check to ALL routes in this router
router.use(authMiddleware, platformAdminMiddleware);

// ── Org Registration Requests ─────────────────
router.get("/requests", platformAdminController.listRequests);
router.patch("/requests/:id/approve", platformAdminController.approveRequest);
router.patch("/requests/:id/reject", platformAdminController.rejectRequest);

// ── Organization Management ───────────────────
router.get("/orgs", platformAdminController.listOrgs);
router.patch("/orgs/:id/deactivate", platformAdminController.deactivateOrg);
router.patch("/orgs/:id/reactivate", platformAdminController.reactivateOrg);
router.patch("/orgs/:id/domains", platformAdminController.updateOrgDomains);

// ── Logo Upload ───────────────────────────────
// POST multipart/form-data with field: logo
router.post("/orgs/:id/logo", upload.single("logo"), platformAdminController.uploadLogo);

// ── Super Admin Assignment ────────────────────
router.post("/orgs/:id/super-admin", platformAdminController.assignSuperAdmin);

// ── Send/Resend Invite ───────────────────────
router.post("/orgs/:id/send-invite", platformAdminController.sendInvite);

// ── Users ─────────────────────────────────────
router.get("/users", platformAdminController.listUsers);

// ── Health / Stats ────────────────────────────
router.get("/stats", platformAdminController.getStats);

module.exports = router;

