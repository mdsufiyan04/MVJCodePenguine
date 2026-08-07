/**
 * subject.controller.js
 *
 * Handlers for org-scoped subject management.
 * All routes require org context (req.orgPool).
 */

const subjectService = require("../services/subject.service");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/org/subjects
 */
async function createSubject(req, res) {
    try {
        if (!req.orgPool) {
            return res.status(400).json({ message: "No organization context" });
        }

        const { name, displayName, description } = req.body;

        if (!name || !displayName) {
            return res.status(400).json({ message: "name and displayName are required" });
        }

        const subject = await subjectService.createSubject(req.orgPool, {
            name,
            display_name: displayName,
            description,
            created_by: req.user.userId,
        });

        return res.status(201).json({ message: "Subject created", subject });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: "Subject with this name already exists" });
        }
        console.error("Create subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/subjects
 */
async function getSubjects(req, res) {
    try {
        if (!req.orgPool) {
            return res.status(400).json({ message: "No organization context" });
        }

        const result = await subjectService.getSubjects(req.orgPool, req.query);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get subjects error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/subjects/:id
 */
async function updateSubject(req, res) {
    try {
        if (!req.orgPool) {
            return res.status(400).json({ message: "No organization context" });
        }

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid subject ID format" });
        }

        const subject = await subjectService.updateSubject(req.orgPool, id, {
            name: req.body.name,
            display_name: req.body.displayName,
            description: req.body.description,
        });

        if (!subject) {
            return res.status(404).json({ message: "Subject not found" });
        }

        return res.status(200).json({ message: "Subject updated", subject });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: "Subject with this name already exists" });
        }
        console.error("Update subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/org/subjects/:id/deactivate
 */
async function deactivateSubject(req, res) {
    try {
        if (!req.orgPool) {
            return res.status(400).json({ message: "No organization context" });
        }

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid subject ID format" });
        }

        const subject = await subjectService.deactivateSubject(req.orgPool, id);

        if (!subject) {
            return res.status(404).json({ message: "Subject not found" });
        }

        return res.status(200).json({ message: "Subject deactivated", subject });
    } catch (err) {
        console.error("Deactivate subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createSubject,
    getSubjects,
    updateSubject,
    deactivateSubject,
};
