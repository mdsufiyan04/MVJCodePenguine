const submissionService = require("../services/submission.service");
const judge0 = require("../services/judge0.service");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/submissions
 * Body: { questionId, sourceCode, language }
 */
async function submitCode(req, res) {
    try {
        const { questionId, sourceCode, language } = req.body;

        if (!questionId || !sourceCode || !language) {
            return res.status(400).json({
                message: "Missing required fields: questionId, sourceCode, language",
            });
        }

        if (!UUID_REGEX.test(questionId)) {
            return res.status(400).json({ message: "Invalid questionId format" });
        }

        const languageId = await judge0.getLanguageId(language);
        if (!languageId) {
            return res.status(400).json({
                message: `Unsupported language: ${language}. Use GET /api/submissions/languages for supported list.`,
            });
        }

        const result = await submissionService.submitCode({
            questionId,
            userId: req.user.userId,
            sourceCode,
            language,
        });

        return res.status(201).json(result);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Submit code error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/submissions/:id
 */
async function getSubmission(req, res) {
    try {
        const { id } = req.params;

        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid submission ID format" });
        }

        const submission = await submissionService.getSubmissionById(id);

        if (!submission) {
            return res.status(404).json({ message: "Submission not found" });
        }

        return res.status(200).json({ submission });
    } catch (err) {
        console.error("Get submission error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/submissions/question/:questionId
 */
async function getQuestionSubmissions(req, res) {
    try {
        const { questionId } = req.params;

        if (!UUID_REGEX.test(questionId)) {
            return res.status(400).json({ message: "Invalid questionId format" });
        }

        const result = await submissionService.getSubmissionsByQuestion(
            questionId,
            req.query
        );

        return res.status(200).json(result);
    } catch (err) {
        console.error("Get question submissions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/submissions/me
 */
async function getMySubmissions(req, res) {
    try {
        const result = await submissionService.getUserSubmissions(
            req.user.userId,
            req.query
        );

        return res.status(200).json(result);
    } catch (err) {
        console.error("Get user submissions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/submissions/languages
 */
async function getSupportedLanguages(req, res) {
    try {
        const languages = await judge0.getSupportedLanguages();
        return res.status(200).json({ languages });
    } catch (err) {
        console.error("Get languages error:", err.message);
        return res.status(500).json({ message: "Failed to fetch supported languages" });
    }
}

module.exports = {
    submitCode,
    getSubmission,
    getQuestionSubmissions,
    getMySubmissions,
    getSupportedLanguages,
};
