const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const {
    createAssessment,
    getAssessments,
    getAssessmentById,
    updateAssessment,
    deleteAssessment,
    publishAssessment,
    archiveAssessment,
    restoreAssessment,
    inviteToAssessment,
    removeInvitee,
    getInvitees,
    getAssessmentResults,
    getStudentResult,
    addSection,
    getSections,
    updateSection,
    deleteSection,
    addAssessmentQuestions,
    getAssessmentQuestions,
    updateAssessmentQuestion,
    removeAssessmentQuestion,
    updateInvitee,
} = require("../controllers/assessment.controller");

// All admin/faculty routes require auth + formal org membership
// Student-facing routes (my, start, take, answer, submit, etc.) are in
// assessment-student.routes.js behind inviteeAccessMiddleware (Tier 2).
router.use(authMiddleware);
router.use(orgRoleMiddleware);

// ── Admin / Super Admin / Faculty CRUD ───────────────────────────
// faculty can create/edit/publish via requirePermission check (respects substitute admin too)
router.post("/", requireRole("admin", "super_admin", "faculty"), requirePermission("create_assessment"), createAssessment);
router.get("/", requireRole("admin", "super_admin", "faculty"), getAssessments);
router.get("/:id", requireRole("student", "admin", "super_admin", "faculty"), getAssessmentById);
router.put("/:id", requireRole("admin", "super_admin", "faculty"), requirePermission("edit_assessment"), updateAssessment);
router.delete("/:id", requireRole("super_admin"), requirePermission("delete_assessment"), deleteAssessment);

// ── Lifecycle ────────────────────────────────────────────────────
router.patch("/:id/publish", requireRole("admin", "super_admin", "faculty"), requirePermission("publish_assessment"), publishAssessment);
router.patch("/:id/archive", requireRole("admin", "super_admin"), archiveAssessment);
router.patch("/:id/restore", requireRole("admin", "super_admin"), restoreAssessment);

// ── Sections ─────────────────────────────────────────────────────
router.post("/:id/sections", requireRole("admin", "super_admin", "faculty"), addSection);
router.get("/:id/sections", requireRole("admin", "super_admin", "faculty"), getSections);
router.put("/:id/sections/:sectionId", requireRole("admin", "super_admin", "faculty"), updateSection);
router.delete("/:id/sections/:sectionId", requireRole("admin", "super_admin", "faculty"), deleteSection);

// ── Section → Questions (used by edit form addSectionQuestions) ──────────────
const { addSectionQuestions: addSectionQuestionsCtrl } = require("../controllers/assessment.controller");
router.post("/:id/sections/:sectionId/questions", requireRole("admin", "super_admin", "faculty"), addSectionQuestionsCtrl);

// ── Questions ─────────────────────────────────────────────────────
router.post("/:id/questions", requireRole("admin", "super_admin", "faculty"), addAssessmentQuestions);
router.get("/:id/questions", requireRole("admin", "super_admin", "faculty"), getAssessmentQuestions);
router.put("/:id/questions/:questionId", requireRole("admin", "super_admin", "faculty"), updateAssessmentQuestion);
router.delete("/:id/questions/:questionId", requireRole("admin", "super_admin"), removeAssessmentQuestion);

// ── Invitees ──────────────────────────────────────────────────────
router.post("/:id/invite", requireRole("admin", "super_admin", "faculty"), inviteToAssessment);
router.get("/:id/invitees", requireRole("admin", "super_admin", "faculty"), getInvitees);
// Allow admin + super_admin to remove/update invitees (admin needs to manage their own assessments)
router.delete("/:id/invitees/:userId", requireRole("admin", "super_admin", "faculty"), removeInvitee);
router.put("/:id/invitees/:userId", requireRole("admin", "super_admin", "faculty"), updateInvitee);

// ── Results (full ranked leaderboard + per-student drill-down) ────────
router.get("/:id/results", requireRole("admin", "super_admin", "faculty"), requirePermission("view_all_results"), getAssessmentResults);
router.get("/:id/results/:studentId", requireRole("admin", "super_admin", "faculty"), requirePermission("view_all_results"), getStudentResult);

// ── Class Assignment (from assessment side) ───────────────────────
const { assignAssessmentToClasses, getAssessmentClasses, unassignAssessmentClasses, reassignAssessmentClasses } = require("../controllers/class.controller");
router.post("/:id/assign-classes", requireRole("admin", "super_admin", "faculty"), assignAssessmentToClasses);
router.put("/:id/assign-classes", requireRole("admin", "super_admin", "faculty"), reassignAssessmentClasses);
router.get("/:id/classes", requireRole("admin", "super_admin", "faculty"), getAssessmentClasses);
router.delete("/:id/classes", requireRole("admin", "super_admin"), unassignAssessmentClasses);

// ── Assessment Taking (admin/faculty — proctoring data viewing only) ─────
const {
    getWarnings,
} = require("../controllers/assessment-taking.controller");

// Proctoring data — admin/faculty view of warning log
router.get("/:id/warnings", requireRole("admin", "super_admin", "faculty"), getWarnings);

module.exports = router;
