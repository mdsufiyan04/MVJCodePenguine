/**
 * global-assessment.controller.js
 *
 * Platform admin handlers for global assessments (practice/prep tests).
 * Reuses assessment.service.js with the global pool.
 */

const assessmentService = require("../services/assessment.service");
const globalPool = require("../config/db");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/assessments
 */
async function createAssessment(req, res) {
    try {
        const { title, sections, invitees } = req.body;
        if (!title) {
            return res.status(400).json({ message: "title is required" });
        }

        // Global assessments don't have class assignments — strip classIds
        const payload = { ...req.body };
        delete payload.classIds;

        const assessment = await assessmentService.createAssessment(
            globalPool,
            payload,
            req.user.userId
        );

        return res.status(201).json({ message: "Assessment created", assessment });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Create global assessment error:", err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/assessments
 */
async function getAssessments(req, res) {
    try {
        const result = await assessmentService.getAssessments(globalPool, req.query);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get global assessments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/assessments/:id
 */
async function getAssessmentById(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.getAssessmentById(globalPool, id);
        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ assessment });
    } catch (err) {
        console.error("Get global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/assessments/:id
 */
async function updateAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.updateAssessment(globalPool, id, req.body);
        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found or no fields to update" });
        }

        return res.status(200).json({ message: "Assessment updated", assessment });
    } catch (err) {
        console.error("Update global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/assessments/:id/publish
 */
async function publishAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.publishAssessment(globalPool, id);
        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({
            message: `Assessment ${assessment.status === "scheduled" ? "scheduled" : "published"}`,
            assessment,
        });
    } catch (err) {
        console.error("Publish global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/assessments/:id/archive
 */
async function archiveAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.archiveAssessment(globalPool, id);
        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ message: "Assessment archived", assessment });
    } catch (err) {
        console.error("Archive global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/assessments/:id/restore
 */
async function restoreAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.restoreAssessment(globalPool, id);
        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ message: "Assessment restored to draft", assessment });
    } catch (err) {
        console.error("Restore global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/assessments/:id/invite
 */
async function inviteToAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { invitees } = req.body;
        if (!Array.isArray(invitees) || invitees.length === 0) {
            return res.status(400).json({ message: "invitees array is required" });
        }

        const added = await assessmentService.addInvitees(globalPool, id, invitees);
        return res.status(201).json({
            message: `${added.length} invitee(s) added`,
            invitees: added,
        });
    } catch (err) {
        console.error("Invite to global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/assessments/:id/invitees
 */
async function getInvitees(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const result = await assessmentService.getInvitees(globalPool, id, req.query);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get global invitees error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/assessments/:id/start
 * Student starts a global practice assessment.
 */
async function startAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const questionOrder = await assessmentService.getOrCreateStudentQuestionOrder(
            globalPool,
            id,
            req.user.userId,
            { skipClassCheck: true, userEmail: req.user.email }
        );

        return res.status(200).json({ message: "Assessment started", questionOrder });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Start global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/assessments/my
 * Student view — lists global assessments available to the user.
 * Global DB has no class tables, so we only check invitees + open-to-all.
 */
async function getMyAssessments(req, res) {
    try {
        const userId = req.user.userId;
        const userEmail = req.user.email ? req.user.email.toLowerCase().trim() : null;
        const { status, page = 1, limit = 20 } = req.query;

        const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
        const safePage = Math.max(parseInt(page) || 1, 1);
        const offset = (safePage - 1) * safeLimit;

        const statusFilter = status ? `AND a.status = '${status}'` : "";

        const query = `
            SELECT DISTINCT a.*,
                s.display_name AS subject_name,
                (SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS question_count,
                (SELECT COALESCE(SUM(COALESCE(aq.marks, 1)), 0) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS total_marks,
                ai.status AS my_status,
                ai.started_at
            FROM assessments a
            LEFT JOIN subjects s ON s.id = a.subject_id
            LEFT JOIN assessment_invitees ai ON ai.assessment_id = a.id
                AND (ai.user_id = $1 OR (ai.user_id IS NULL AND LOWER(ai.email) = LOWER($2)))
            WHERE a.is_active = true
              AND a.status IN ('active', 'scheduled')
              AND (
                  ai.id IS NOT NULL
                  OR a.is_open_to_all = true
              )
              ${statusFilter}
            ORDER BY a.start_time ASC NULLS LAST
            LIMIT $3 OFFSET $4
        `;
        const result = await globalPool.query(query, [userId, userEmail, safeLimit, offset]);

        const countQuery = `
            SELECT COUNT(DISTINCT a.id)
            FROM assessments a
            LEFT JOIN assessment_invitees ai ON ai.assessment_id = a.id
                AND (ai.user_id = $1 OR (ai.user_id IS NULL AND LOWER(ai.email) = LOWER($2)))
            WHERE a.is_active = true
              AND a.status IN ('active', 'scheduled')
              AND (
                  ai.id IS NOT NULL
                  OR a.is_open_to_all = true
              )
              ${statusFilter}
        `;
        const countResult = await globalPool.query(countQuery, [userId, userEmail]);

        return res.status(200).json({
            assessments: result.rows.map((a) => ({
                id: a.id,
                title: a.title,
                description: a.description,
                subjectName: a.subject_name,
                status: a.status,
                startTime: a.start_time,
                endTime: a.end_time,
                durationMinutes: a.duration_minutes,
                questionCount: parseInt(a.question_count),
                totalMarks: parseInt(a.total_marks) || 0,
                isOpenToAll: a.is_open_to_all,
                // Assessment configuration
                allow_back_and_forth: a.allow_back_and_forth,
                shuffle_questions: a.shuffle_questions,
                shuffle_options: a.shuffle_options,
                negative_marking_enabled: a.negative_marking_enabled,
                default_negative_type: a.default_negative_type,
                default_negative_value: a.default_negative_value,
                enable_screen_recording: a.enable_screen_recording,
                enable_video_recording: a.enable_video_recording,
                enable_audio_recording: a.enable_audio_recording,
                myStatus: a.my_status || "not_started",
                startedAt: a.started_at || null,
            })),
            pagination: {
                page: safePage,
                limit: safeLimit,
                total: parseInt(countResult.rows[0].count),
            },
        });
    } catch (err) {
        console.error("Get my global assessments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/assessments/:id/take
 * Student view — get global assessment questions in shuffled order.
 */
async function takeAssessment(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const data = await assessmentService.getAssessmentForStudent(
            globalPool,
            id,
            req.user.userId,
            { submissionsTable: 'assessment_submissions' }
        );

        return res.status(200).json(data);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Take global assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    createAssessment,
    getAssessments,
    getAssessmentById,
    updateAssessment,
    publishAssessment,
    archiveAssessment,
    restoreAssessment,
    inviteToAssessment,
    removeInvitee,
    getInvitees,
    addSection,
    getSections,
    updateSection,
    deleteSection,
    addAssessmentQuestions,
    getAssessmentQuestions,
    updateAssessmentQuestion,
    removeAssessmentQuestion,
    startAssessment,
    getMyAssessments,
    takeAssessment,
};

// ── Invitee removal ──────────────────────────

async function removeInvitee(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { userId, email } = req.body;
        if (!userId && !email) return res.status(400).json({ message: "userId or email is required" });

        const removed = await assessmentService.removeInvitee(globalPool, id, { userId, email });
        if (!removed) return res.status(404).json({ message: "Invitee not found" });

        return res.status(200).json({ message: "Invitee removed", invitee: removed });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("Remove global invitee error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── Section CRUD ─────────────────────────────

async function addSection(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });
        if (!req.body.title) return res.status(400).json({ message: "title is required" });

        const section = await assessmentService.addSection(globalPool, id, req.body);
        return res.status(201).json({ message: "Section added", section });
    } catch (err) {
        console.error("Add global section error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

async function getSections(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const sections = await assessmentService.getSections(globalPool, id);
        return res.status(200).json({ sections });
    } catch (err) {
        console.error("Get global sections error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

async function updateSection(req, res) {
    try {
        const { id, sectionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(sectionId)) return res.status(400).json({ message: "Invalid ID" });

        const section = await assessmentService.updateSection(globalPool, id, sectionId, req.body);
        if (!section) return res.status(404).json({ message: "Section not found or nothing to update" });

        return res.status(200).json({ message: "Section updated", section });
    } catch (err) {
        console.error("Update global section error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

async function deleteSection(req, res) {
    try {
        const { id, sectionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(sectionId)) return res.status(400).json({ message: "Invalid ID" });

        const section = await assessmentService.deleteSection(globalPool, id, sectionId);
        if (!section) return res.status(404).json({ message: "Section not found" });

        return res.status(200).json({ message: "Section deleted", section });
    } catch (err) {
        console.error("Delete global section error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── Questions Management ─────────────────────

async function addAssessmentQuestions(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const { questions } = req.body;
        if (!Array.isArray(questions) || questions.length === 0) return res.status(400).json({ message: "questions array is required" });

        const added = await assessmentService.addQuestions(globalPool, id, questions);
        return res.status(201).json({ message: `${added.length} question(s) added`, questions: added });
    } catch (err) {
        console.error("Add global questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

async function getAssessmentQuestions(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) return res.status(400).json({ message: "Invalid assessment ID" });

        const questions = await assessmentService.getAssessmentQuestions(globalPool, id);
        return res.status(200).json({ questions });
    } catch (err) {
        console.error("Get global assessment questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

async function updateAssessmentQuestion(req, res) {
    try {
        const { id, questionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Invalid ID" });

        const updated = await assessmentService.updateAssessmentQuestion(globalPool, id, questionId, req.body);
        if (!updated) return res.status(404).json({ message: "Question not found or nothing to update" });

        return res.status(200).json({ message: "Question updated", question: updated });
    } catch (err) {
        console.error("Update global assessment question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

async function removeAssessmentQuestion(req, res) {
    try {
        const { id, questionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(questionId)) return res.status(400).json({ message: "Invalid ID" });

        const removed = await assessmentService.removeQuestion(globalPool, id, questionId);
        if (!removed) return res.status(404).json({ message: "Question not found in assessment" });

        return res.status(200).json({ message: "Question removed", question: removed });
    } catch (err) {
        console.error("Remove global assessment question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}
