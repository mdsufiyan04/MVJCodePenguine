/**
 * permission.routes.js
 *
 * Routes for managing org-level RBAC permissions.
 * GET: any authenticated org member can view
 * PUT: super_admin only can modify
 */

const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const { getPermissions, updatePermissions, getMyPermissions, updateMemberPermissions } = require("../controllers/permission.controller");

router.use(authMiddleware);
router.use(orgRoleMiddleware);

// View role-level permissions (any org member)
router.get("/", requireRole("super_admin", "admin", "faculty"), getPermissions);

// Get THIS user's personal permission array
router.get("/me", requireRole("super_admin", "admin", "faculty"), getMyPermissions);

// Update role→permission mappings (super_admin only)
router.put("/", requireRole("super_admin"), updatePermissions);

// Update a specific member's personal permissions (super_admin only)
router.put("/member/:userId", requireRole("super_admin"), updateMemberPermissions);

module.exports = router;
