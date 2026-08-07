/**
 * student.routes.js
 *
 * Org-scoped student management routes.
 * All routes require org subdomain context.
 *
 * POST   /api/org/students                  → add individual student (super_admin)
 * GET    /api/org/students                  → list students (super_admin)
 * GET    /api/org/students/:id              → get single student (super_admin)
 * PUT    /api/org/students/:id              → update student (super_admin)
 * DELETE /api/org/students/:id              → soft delete student (super_admin)
 * POST   /api/org/students/promote          → promote students (super_admin)
 * POST   /api/org/students/bulk-upload      → CSV upload (super_admin)
 * GET    /api/org/students/bulk-upload/sample → download sample CSV (public)
 */

const express = require("express");
const router = express.Router();
const multer = require("multer");

const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const studentController = require("../controllers/student.controller");

// Multer: memory storage for CSV parsing
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === "text/csv" || file.originalname.endsWith(".csv")) {
            cb(null, true);
        } else {
            cb(new Error("Only CSV files are allowed"), false);
        }
    },
});

// Public — sample CSV download
router.get("/bulk-upload/sample", studentController.downloadSampleCSV);

// Protected — require auth + org membership
router.use(authMiddleware, orgRoleMiddleware);

// View students: admin, super_admin, and faculty can view
router.get("/", requireRole("super_admin", "admin", "faculty"), studentController.listStudents);
router.get("/:id", requireRole("super_admin", "admin", "faculty"), studentController.getStudent);

// Toggle substitute admin on a faculty member
// Admin can only toggle faculty in their own dept (enforced in controller)
// Super_admin can toggle anyone
router.patch(
    "/:id/substitute-admin",
    requireRole("super_admin", "admin"),
    studentController.toggleSubstituteAdmin
);

// Manage operations: super_admin only
router.post("/promote", requireRole("super_admin"), studentController.promoteStudents);
router.post(
    "/bulk-upload",
    requireRole("super_admin"),
    upload.single("file"),
    studentController.bulkUploadStudents,
);
router.post("/", requireRole("super_admin", "admin"), studentController.addStudent);
router.put("/:id", requireRole("super_admin", "admin"), studentController.updateStudent);
router.delete("/:id", requireRole("super_admin"), studentController.deleteStudent);

module.exports = router;
