/**
 * invite.routes.js
 *
 * Public routes — no auth middleware needed.
 * Mounted at: /api/invite
 *
 *   GET  /api/invite/validate?token=xxx   → check if invite is valid
 *   POST /api/invite/create-super-admin   → complete org setup + get JWT
 *   POST /api/invite/accept               → accept any role invite (admin, etc.)
 */

const express = require("express");
const router = express.Router();
const { validateInvite, createSuperAdmin, acceptInvite } = require("../controllers/invite.controller");

router.get("/validate", validateInvite);
router.post("/create-super-admin", createSuperAdmin);
router.post("/accept", acceptInvite);

module.exports = router;
