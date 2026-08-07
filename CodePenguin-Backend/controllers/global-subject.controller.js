/**
 * global-subject.controller.js
 *
 * Handlers for platform-admin subject management (global DB).
 * Reuses subject.service.js with the global pool.
 */

const subjectService = require("../services/subject.service");
const globalPool = require("../config/db");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/subjects
 */
async function createSubject(req, res) {
    try {
        const { name, displayName, description } = req.body;

        if (!name || !displayName) {
            return res.status(400).json({ message: "name and displayName are required" });
        }

        const subject = await subjectService.createSubject(globalPool, {
            name,
            display_name: displayName,
            description: description || null,
            created_by: req.user?.userId || null,
        });

        return res.status(201).json({ message: "Subject created", subject });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: "Subject with this name already exists" });
        }
        console.error("Create global subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/subjects
 */
async function getSubjects(req, res) {
    try {
        const result = await subjectService.getSubjects(globalPool, req.query);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get global subjects error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/subjects/:id
 */
async function getSubjectById(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid subject ID" });
        }

        const subject = await subjectService.getSubjectById(globalPool, id);
        if (!subject) {
            return res.status(404).json({ message: "Subject not found" });
        }

        return res.status(200).json({ subject });
    } catch (err) {
        console.error("Get global subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/subjects/:id
 */
async function updateSubject(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid subject ID" });
        }

        const updateData = {};
        if (req.body.name !== undefined) updateData.name = req.body.name;
        if (req.body.displayName !== undefined) updateData.display_name = req.body.displayName;
        if (req.body.description !== undefined) updateData.description = req.body.description;

        const subject = await subjectService.updateSubject(globalPool, id, updateData);
        if (!subject) {
            return res.status(404).json({ message: "Subject not found or no fields to update" });
        }

        return res.status(200).json({ message: "Subject updated", subject });
    } catch (err) {
        if (err.code === "23505") {
            return res.status(409).json({ message: "Subject with this name already exists" });
        }
        console.error("Update global subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/subjects/:id/deactivate
 */
async function deactivateSubject(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid subject ID" });
        }

        const subject = await subjectService.deactivateSubject(globalPool, id);
        if (!subject) {
            return res.status(404).json({ message: "Subject not found" });
        }

        return res.status(200).json({ message: "Subject deactivated", subject });
    } catch (err) {
        console.error("Deactivate global subject error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createSubject,
    getSubjects,
    getSubjectById,
    updateSubject,
    deactivateSubject,
};
