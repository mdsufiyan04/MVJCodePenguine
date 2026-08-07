/**
 * class.routes.js
 *
 * Org-scoped class management: CRUD, student enrollment, assessment assignment.
 * Mounted at /api/org/classes
 */

const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const {
    getClasses,
    createClass,
    getClassById,
    updateClass,
    deleteClass,
    getClassStudents,
    addStudentsToClass,
    bulkAddStudentsToClass,
    removeStudentFromClass,
    bulkRemoveStudents,
    assignAssessments,
    getClassAssessments,
    unassignAssessment,
} = require("../controllers/class.controller");

// All routes: auth → org role → admin or super_admin
router.use(authMiddleware, orgRoleMiddleware);

// ── Class CRUD ───────────────────────────────
router.get("/", requireRole("admin", "super_admin", "faculty"), getClasses);
router.post("/", requireRole("admin", "super_admin"), createClass);
router.get("/:classId", requireRole("admin", "super_admin", "faculty"), getClassById);
router.put("/:classId", requireRole("admin", "super_admin"), updateClass);
router.delete("/:classId", requireRole("super_admin"), deleteClass);

// ── Student Enrollment ───────────────────────
router.get("/:classId/students", requireRole("admin", "super_admin", "faculty"), getClassStudents);
router.post("/:classId/students", requireRole("admin", "super_admin"), addStudentsToClass);
router.post("/:classId/students/bulk", requireRole("admin", "super_admin"), bulkAddStudentsToClass);
router.delete("/:classId/students/:studentId", requireRole("admin", "super_admin"), removeStudentFromClass);
router.delete("/:classId/students", requireRole("admin", "super_admin"), bulkRemoveStudents);

// ── Assessment ↔ Class Assignment ────────────
router.post("/:classId/assessments", requireRole("admin", "super_admin"), assignAssessments);
router.get("/:classId/assessments", requireRole("admin", "super_admin", "faculty"), getClassAssessments);
router.delete("/:classId/assessments/:assessmentId", requireRole("admin", "super_admin"), unassignAssessment);


module.exports = router;
