const questionService = require("../services/question.service");

// ── UUID format validator ───────────────────────
const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_TYPES = ["coding", "mcq", "theory", "sql", "output", "debugging"];
const VALID_DIFFICULTIES = ["easy", "medium", "hard"];

// ── Handlers ────────────────────────────────────

/**
 * POST /api/questions
 */
async function createQuestion(req, res) {
    try {
        const { title, description, type, difficulty, subject } = req.body;

        // Validate required fields
        if (!title || !description || !type || !difficulty || !subject) {
            return res.status(400).json({
                message:
                    "Missing required fields: title, description, type, difficulty, subject",
            });
        }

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

        // Attach creator from JWT
        const data = {
            ...req.body,
            created_by: req.user.userId || null,
        };

        const question = await questionService.createQuestion(data);

        return res.status(201).json({
            message: "Question created successfully",
            question,
        });
    } catch (err) {
        // Metadata validation errors
        if (err.message.startsWith("Metadata for type")) {
            return res.status(400).json({ message: err.message });
        }
        console.error("Create question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/questions
 * Query params: type, difficulty, subject, topic, search, page, limit, includeInactive
 */
async function getQuestions(req, res) {
    try {
        const result = await questionService.getQuestions(req.query);

        return res.status(200).json(result);
    } catch (err) {
        console.error("Get questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/questions/:id
 */
async function getQuestionById(req, res) {
    try {
        const { id } = req.params;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID format" });
        }

        const question = await questionService.getQuestionById(id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({ question });
    } catch (err) {
        console.error("Get question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/questions/:id
 */
async function updateQuestion(req, res) {
    try {
        const { id } = req.params;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID format" });
        }

        // Validate type/difficulty if provided in update
        if (req.body.type && !VALID_TYPES.includes(req.body.type)) {
            return res.status(400).json({
                message: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}`,
            });
        }

        if (
            req.body.difficulty &&
            !VALID_DIFFICULTIES.includes(req.body.difficulty)
        ) {
            return res.status(400).json({
                message: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
            });
        }

        const question = await questionService.updateQuestion(id, req.body);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({
            message: "Question updated successfully",
            question,
        });
    } catch (err) {
        if (err.message.startsWith("Metadata for type")) {
            return res.status(400).json({ message: err.message });
        }
        console.error("Update question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/questions/:id/deactivate
 */
async function deactivateQuestion(req, res) {
    try {
        const { id } = req.params;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID format" });
        }

        const question = await questionService.deactivateQuestion(id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({
            message: "Question deactivated (soft deleted)",
            question,
        });
    } catch (err) {
        console.error("Deactivate question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/questions/:id/activate
 */
async function activateQuestion(req, res) {
    try {
        const { id } = req.params;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid question ID format" });
        }

        const question = await questionService.activateQuestion(id);

        if (!question) {
            return res.status(404).json({ message: "Question not found" });
        }

        return res.status(200).json({
            message: "Question activated",
            question,
        });
    } catch (err) {
        console.error("Activate question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createQuestion,
    getQuestions,
    getQuestionById,
    updateQuestion,
    deactivateQuestion,
    activateQuestion,
};
