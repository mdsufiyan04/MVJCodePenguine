const express = require("express");
const multer = require("multer");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const {
    requestOtp,
    verifyOtp,
    completeProfile,
    requestOrg,
    getMe,
} = require("../controllers/auth.controller");

// multer — memory storage for logo upload on request-org
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
    fileFilter: (_req, file, cb) => {
        if (file.mimetype.startsWith("image/")) cb(null, true);
        else cb(new Error("Only image files are allowed"), false);
    },
});

// ── Public routes (no auth required) ─────────
router.post("/request-otp", requestOtp);
router.post("/verify-otp", verifyOtp);
router.post("/complete-profile", completeProfile);
router.post("/request-org", upload.fields([
    { name: "logo", maxCount: 1 },
    { name: "idProof", maxCount: 1 },
]), requestOrg);  // multipart/form-data with optional logo + idProof files


// ── Authenticated routes ──────────────────────
router.get("/me", authMiddleware, getMe);

module.exports = router;


