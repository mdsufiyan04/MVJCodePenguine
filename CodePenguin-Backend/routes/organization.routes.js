const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    createOrganization,
    listOrganizations,
    getOrganization,
    joinOrganization,
    addMember,
    sendAdminInvite,
} = require("../controllers/organization.controller");

// Public
router.get("/", listOrganizations);
router.get("/:id", getOrganization);

// Authenticated
router.post("/", authMiddleware, createOrganization);
router.post("/:id/join", authMiddleware, joinOrganization);
router.post("/:id/members", authMiddleware, addMember);
router.post("/:id/invite-admin", authMiddleware, sendAdminInvite);

module.exports = router;
