/**
 * faculty.routes.js
 *
 * Routes for admin-level faculty management within an org.
 * Mounted at: /api/org/faculty
 *
 * POST /api/org/faculty/invite       → admin invites faculty (email + dept)
 * GET  /api/org/faculty              → list faculty in org (admin view)
 */

const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const {
  inviteFaculty,
  listFaculty,
  listMembers,
  listInvites,
  revokeInvite,
  resendInvite,
  removeMember,
} = require("../controllers/faculty.controller");

router.use(authMiddleware);
router.use(orgRoleMiddleware);

// Any admin (or substitute admin) can list faculty
router.get("/", requireRole("super_admin", "admin"), listFaculty);

// Super admin + admin can list all members (super_admin sees admins+faculty, admin sees faculty only)
router.get("/members", requireRole("super_admin", "admin"), listMembers);

// Admins can invite faculty to their org/dept
router.post("/invite", requireRole("super_admin", "admin"), inviteFaculty);

// Pending invites management (super_admin only)
router.get("/invites", requireRole("super_admin", "admin"), listInvites);
router.delete("/invites/:token", requireRole("super_admin"), revokeInvite);
router.post("/invites/:token/resend", requireRole("super_admin", "admin"), resendInvite);

// Remove a member from the org (super_admin only — soft delete)
router.delete("/members/:userId", requireRole("super_admin"), removeMember);

module.exports = router;
