const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    createDemoRequest,
    listDemoRequests,
    updateDemoStatus,
} = require("../controllers/demo.controller");

// Public — anyone can submit a demo request
router.post("/", createDemoRequest);

// Authenticated — admin views
router.get("/", authMiddleware, listDemoRequests);
router.patch("/:id/status", authMiddleware, updateDemoStatus);

module.exports = router;
