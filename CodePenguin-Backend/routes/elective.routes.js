/**
 * elective.routes.js
 *
 * Org-scoped elective management routes.
 *
 * Visibility rules:
 *   super_admin  → all electives in the org
 *   admin        → all electives in their department
 *   faculty      → only electives they created OR are in elective_faculty for
 *
 * Mutation rules:
 *   create/update elective     → admin | super_admin | faculty with manage_electives
 *   manage students            → admin | super_admin | faculty with manage_electives
 *   assign/remove faculty      → admin | super_admin only
 *
 * Routes:
 *   GET    /api/org/electives
 *   POST   /api/org/electives
 *   GET    /api/org/electives/:electiveId
 *   PUT    /api/org/electives/:electiveId
 *   DELETE /api/org/electives/:electiveId
 *
 *   GET    /api/org/electives/:electiveId/students
 *   POST   /api/org/electives/:electiveId/students
 *   POST   /api/org/electives/:electiveId/students/bulk
 *   DELETE /api/org/electives/:electiveId/students/:studentId
 *
 *   GET    /api/org/electives/:electiveId/faculty         (admin/super_admin)
 *   POST   /api/org/electives/:electiveId/faculty         (admin/super_admin)
 *   DELETE /api/org/electives/:electiveId/faculty/:userId (admin/super_admin)
 *
 *   POST   /api/org/electives/:electiveId/assessments     (admin/super_admin/faculty)
 */

const express = require("express");
const router = express.Router();

const authMiddleware       = require("../middleware/auth.middleware");
const orgRoleMiddleware    = require("../middleware/orgRole.middleware");
const { requireRole }      = require("../middleware/requireRole.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const electiveController   = require("../controllers/elective.controller");

// All routes require auth + org membership
router.use(authMiddleware, orgRoleMiddleware);

// ── Read (faculty scoped automatically in controller)
router.get("/",    requireRole("super_admin", "admin", "faculty"), electiveController.listElectives);
router.get("/:electiveId", requireRole("super_admin", "admin", "faculty"), electiveController.getElective);

// ── Create / Update / Delete (admin/super_admin OR faculty with manage_electives)
router.post(   "/",            electiveController.createElectiveGated);
router.put(    "/:electiveId", electiveController.updateElectiveGated);
router.delete( "/:electiveId", requireRole("super_admin", "admin"), electiveController.deleteElective);

// ── Student management (admin/super_admin OR faculty with manage_electives)
router.get(    "/:electiveId/students",               requireRole("super_admin", "admin", "faculty"), electiveController.listStudents);
router.post(   "/:electiveId/students/bulk",          electiveController.manageStudentsGated, electiveController.bulkAddStudents);
router.post(   "/:electiveId/students",               electiveController.manageStudentsGated, electiveController.addStudent);
router.delete( "/:electiveId/students/:studentId",    electiveController.manageStudentsGated, electiveController.removeStudent);

// ── Faculty assignment (admin/super_admin only)
router.get(    "/:electiveId/faculty",               requireRole("super_admin", "admin"), electiveController.listElectiveFaculty);
router.post(   "/:electiveId/faculty",               requireRole("super_admin", "admin"), electiveController.assignFaculty);
router.delete( "/:electiveId/faculty/:userId",       requireRole("super_admin", "admin"), electiveController.removeFaculty);

// ── Assessment assignment ──────────────────────────────────────────────────
// Assigns an assessment to this elective AND auto-invites all elective students
// into assessment_invitees — same approach as class student auto-invite.
// Idempotent: safe to call multiple times (ON CONFLICT DO NOTHING on both tables).
router.post(   "/:electiveId/assessments",           electiveController.manageStudentsGated, electiveController.assignAssessmentToElective);

module.exports = router;

