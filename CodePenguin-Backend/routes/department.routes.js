const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/auth.middleware");
const orgRoleMiddleware = require("../middleware/orgRole.middleware");
const { requireRole } = require("../middleware/requireRole.middleware");
const departmentController = require("../controllers/department.controller");

// ── Read routes — any authenticated org member ──────────────────────────────
// (admins and faculty need to read dept list for invite flows, etc.)
router.get(
  "/",
  authMiddleware, orgRoleMiddleware,
  departmentController.getDepartments
);
router.get(
  "/:id",
  authMiddleware, orgRoleMiddleware,
  departmentController.getDepartmentById
);

// ── Mutation routes — super_admin only ──────────────────────────────────────
router.use(authMiddleware, orgRoleMiddleware, requireRole("super_admin"));
router.post("/", departmentController.createDepartment);
router.put("/:id", departmentController.updateDepartment);
router.delete("/:id", departmentController.deleteDepartment);

module.exports = router;

