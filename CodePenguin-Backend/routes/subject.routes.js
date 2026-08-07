const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const {
    createSubject,
    getSubjects,
    updateSubject,
    deactivateSubject,
} = require("../controllers/subject.controller");

// All subject routes require auth + org membership
router.use(authMiddleware);
router.use(orgRoleMiddleware);

// ── CRUD ─────────────────────────────────────
router.post("/", createSubject);           // admin/super_admin
router.get("/", getSubjects);              // any org member
router.put("/:id", updateSubject);         // admin/super_admin
router.patch("/:id/deactivate", deactivateSubject); // admin/super_admin

module.exports = router;
