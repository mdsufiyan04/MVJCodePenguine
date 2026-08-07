/**
 * org-question.controller.js
 *
 * Handlers for org-scoped question bank.
 * Super Admin & Admin can create/edit MCQs only.
 * Coding questions are global (platform admin only).
 *
 * All routes require org context (req.orgPool) + authentication.
 */

const orgQuestionService = require("../services/org-question.service");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Only MCQ is allowed at org level. Coding questions are platform-level only.
const ORG_ALLOWED_TYPES = ["mcq"];

const VALID_TYPES = [
    "mcq", "coding", "short_descriptive", "long_descriptive",
    "output_based", "debugging", "sql_query",
];

const VALID_DIFFICULTIES = ["easy", "medium", "hard"];

// ── Guard ──
function requireOrgPool(req, res) {
    if (!req.orgPool) {
        res.status(400).json({ message: "No organization context. Use an org subdomain." });
        return false;
    }
    return true;
}

/**
 * Block non-MCQ question types for org-level users.
 * Only platform admins (via global routes) can create coding questions.
 */
function enforceOrgQuestionType(type, req, res) {
    if (!ORG_ALLOWED_TYPES.includes(type)) {
        res.status(403).json({
            message: `Only MCQ questions can be created at the organization level. '${type}' questions are managed by platform admins.`,
        });
        return false;
    }
    return true;
}

/**
 * POST /api/org/questions
 * Admin/Super Admin creates a new MCQ question in the org question bank.
 */
async function createQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { title, type, difficulty } = req.body;

        if (!title || !type || !difficulty) {
            return res.status(400).json({
                message: "Missing required fields: title, type, difficulty",
            });
        }

        // ── SECURITY: Block coding question creation ──
        if (!enforceOrgQuestionType(type, req, res)) return;

        if (!VALID_TYPES.includes(type)) {
            return res.status(400).json({
                message: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`,
            });
        }

        if (!VALID_DIFFICULTIES.includes(difficulty)) {
            return res.status(400).json({
                message: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
            });
        }

        // MCQ-specific validation
        if (type === "mcq" && (!req.body.options || !Array.isArray(req.body.options))) {
            return res.status(400).json({
                message: "MCQ questions require an 'options' array",
            });
        }

        const question = await orgQuestionService.createQuestion(req.orgPool, {
            ...req.body,
            created_by: req.user.uid,
        });

        return res.status(201).json({ message: "Question created", question });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Create org question error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/questions
 * List org-scoped questions with filters.
 */
async function getQuestions(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        // ── Role-based scoping ──
        // Admin sees only questions they created; super_admin sees all.
        const filters = { ...req.query };
        if (req.role === "admin") {
            filters.createdBy = req.user.uid;
        }

        const result = await orgQuestionService.getQuestions(req.orgPool, filters);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get org questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/questions/:id
 */
async function getQuestionById(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        const question = await orgQuestionService.getQuestionById(req.orgPool, id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ question });
    } catch (err) {
        console.error("Get org question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/questions/:id
 * Update a question — only MCQ allowed at org level.
 */
async function updateQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        // ── SECURITY: If trying to change type to coding, block it ──
        if (req.body.type && !enforceOrgQuestionType(req.body.type, req, res)) return;

        // Also check if the existing question is a coding question (can't edit those)
        const existing = await orgQuestionService.getQuestionById(req.orgPool, id);
        if (!existing) {
            return res.status(404).json({ message: "Question not found" });
        }
        if (!ORG_ALLOWED_TYPES.includes(existing.type)) {
            return res.status(403).json({
                message: `Cannot edit '${existing.type}' questions at org level. Only MCQ questions can be edited.`,
            });
        }

        if (req.body.type && !VALID_TYPES.includes(req.body.type)) {
            return res.status(400).json({
                message: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`,
            });
        }

        if (req.body.difficulty && !VALID_DIFFICULTIES.includes(req.body.difficulty)) {
            return res.status(400).json({
                message: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
            });
        }

        const question = await orgQuestionService.updateQuestion(req.orgPool, id, req.body);

        if (!question) {
            return res.status(404).json({ message: "Question not found or no fields to update" });
        }

        return res.status(200).json({ message: "Question updated", question });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Update org question error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/questions/:id
 * Super Admin only — soft delete (set is_active = false).
 * Cannot delete coding questions at org level.
 */
async function deleteQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        // Check if it's a coding question — can't delete at org level
        const existing = await orgQuestionService.getQuestionById(req.orgPool, id);
        if (!existing) {
            return res.status(404).json({ message: "Question not found" });
        }
        if (!ORG_ALLOWED_TYPES.includes(existing.type)) {
            return res.status(403).json({
                message: `Cannot delete '${existing.type}' questions at org level.`,
            });
        }

        const question = await orgQuestionService.deactivateQuestion(req.orgPool, id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ message: "Question deleted", question });
    } catch (err) {
        console.error("Delete org question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/org/questions/:id/deactivate
 */
async function deactivateQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        const question = await orgQuestionService.deactivateQuestion(req.orgPool, id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ message: "Question deactivated", question });
    } catch (err) {
        console.error("Deactivate org question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/org/questions/:id/activate
 */
async function activateQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID" });
        }

        const question = await orgQuestionService.activateQuestion(req.orgPool, id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ message: "Question activated", question });
    } catch (err) {
        console.error("Activate org question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/questions/import-global
 *
 * Allows org Admins/Faculty/SuperAdmins to import a coding question
 * from the Global Question Bank into their Org's local question pool.
 *
 * Body: { global_question_id: UUID }
 *
 * If the question was already imported, returns the existing local copy.
 * The local copy is marked is_imported_global=true and cannot be edited/deleted
 * by org users.
 */
async function importGlobalCodingQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { global_question_id } = req.body;
        if (!global_question_id || !UUID_REGEX.test(global_question_id)) {
            return res.status(400).json({ message: "global_question_id must be a valid UUID" });
        }

        if (!req.globalPool) {
            return res.status(500).json({ message: "Global DB not available" });
        }

        const question = await orgQuestionService.importGlobalCodingQuestion(
            req.orgPool,
            req.globalPool,
            global_question_id,
            req.user.userId
        );

        return res.status(200).json({
            message: "Coding question imported successfully",
            question,
        });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Import global coding question error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createQuestion,
    getQuestions,
    getQuestionById,
    updateQuestion,
    deleteQuestion,
    deactivateQuestion,
    activateQuestion,
    importGlobalCodingQuestion,
};
