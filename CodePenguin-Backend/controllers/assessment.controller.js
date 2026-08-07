/**
 * assessment.controller.js
 *
 * Handlers for org-scoped assessment management.
 * All routes require org context (req.orgPool) + authentication.
 */

const assessmentService = require("../services/assessment.service");

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/org/assessments/:id/results/:studentId
 * Admin view — per-question drill-down for one student.
 */
async function getStudentResult(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, studentId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(studentId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const data = await assessmentService.getStudentResult(
            req.orgPool,
            req.globalPool,
            id,
            studentId
        );

        return res.status(200).json(data);
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("Get student result error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/:id/results
 * Admin view — full ranked results for all invitees (scores, profile, proctoring).
 */
async function getAssessmentResults(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const data = await assessmentService.getAssessmentResults(
            req.orgPool,
            req.globalPool,
            id,
            req.query
        );

        return res.status(200).json(data);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Get assessment results error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── Guard helper ──
function requireOrgPool(req, res) {
    if (!req.orgPool) {
        res.status(400).json({ message: "No organization context. Use an org subdomain." });
        return false;
    }
    return true;
}

/**
 * POST /api/org/assessments
 */
async function createAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { title, sections, invitees } = req.body;
        if (!title) {
            return res.status(400).json({ message: "title is required" });
        }
        if (!sections || !Array.isArray(sections) || sections.length === 0) {
            return res.status(400).json({ message: "sections is required and must be a non-empty array" });
        }
        if (invitees && !Array.isArray(invitees)) {
            return res.status(400).json({ message: "invitees must be an array if provided" });
        }

        const assessment = await assessmentService.createAssessment(
            req.orgPool,
            req.globalPool,   // needed for email resolution from class/elective user_ids
            req.body,
            req.user.uid,
            {
                role:     req.role,
                deptCode: req.deptId || null,
                orgId:    req.orgId  || null,  // passed to resolveInviteesToEmails for eager org membership
            }
        );

        return res.status(201).json({
            message: "Assessment created",
            assessment,
        });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Create assessment error:", err.stack || err.message || err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments
 */
async function getAssessments(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const result = await assessmentService.getAssessments(
            req.orgPool,
            req.query,   // includes creatorId, creatorRole, status, search, page etc.
            {
                role:      req.role,
                userId:    req.user.uid,
                orgId:     req.orgId,
                deptCode:  req.deptId || null, // TEXT dept code from organization_members.department
                globalPool: req.globalPool,
            }
        );
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get assessments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/:id
 */
async function getAssessmentById(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.getAssessmentById(req.orgPool, id);

        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ assessment });
    } catch (err) {
        console.error("Get assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/assessments/:id
 */
async function updateAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.updateAssessment(req.orgPool, id, req.body);

        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found or no fields to update" });
        }

        return res.status(200).json({ message: "Assessment updated", assessment });
    } catch (err) {
        console.error("Update assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/org/assessments/:id/publish
 */
async function publishAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.publishAssessment(req.orgPool, id);

        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        // Guard: refuse re-publishing an already-active/completed/archived assessment
        if (assessment._alreadyPublished) {
            return res.status(409).json({
                message: `Assessment is already '${assessment.status}' and cannot be published again`,
            });
        }

        return res.status(200).json({
            message: `Assessment ${assessment.status === "scheduled" ? "scheduled" : "published"}`,
            assessment,
        });
    } catch (err) {
        console.error("Publish assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}


/**
 * PATCH /api/org/assessments/:id/archive
 */
async function archiveAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.archiveAssessment(req.orgPool, id);

        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ message: "Assessment archived", assessment });
    } catch (err) {
        console.error("Archive assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/org/assessments/:id/restore
 * Restore an archived or deleted assessment back to draft.
 */
async function restoreAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const assessment = await assessmentService.restoreAssessment(req.orgPool, id);
        if (!assessment) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ message: "Assessment restored to draft", assessment });
    } catch (err) {
        console.error("Restore assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/assessments/:id/invite
 * Accepts any combination of:
 *   invitees   = [{ email, user_id?, full_name? }]  (individual)
 *   class_ids  = [UUID, ...]                         (bulk via class)
 *   elective_ids = [UUID, ...]                       (bulk via elective)
 */
async function inviteToAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { invitees = [], class_ids = [], elective_ids = [] } = req.body;
        if (!invitees.length && !class_ids.length && !elective_ids.length) {
            return res.status(400).json({
                message: "Provide at least one of: invitees[], class_ids[], elective_ids[]",
            });
        }

        const added = await assessmentService.addInvitees(
            req.orgPool,
            req.globalPool,
            id,
            { invitees, class_ids, elective_ids },
            req.orgId   // passed through for eager org membership grant
        );

        return res.status(201).json({
            message: `${added.length} invitee(s) added`,
            invitees: added,
        });
    } catch (err) {
        console.error("Invite to assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/:id/invitees
 */
async function getInvitees(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const result = await assessmentService.getInvitees(req.orgPool, id, req.query);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Get invitees error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/assessments/:id/start
 * Student starts the assessment — generates shuffled question order.
 */
async function startAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        // ── Server-side time window gate ──────────────────────────────────
        // Use PostgreSQL now() — never trust the client's clock.
        const timeCheck = await req.orgPool.query(
            `SELECT
                 status,
                 start_time,
                 end_time,
                 CASE
                     WHEN start_time IS NOT NULL AND now() < start_time
                         THEN 'not_started'
                     WHEN end_time IS NOT NULL AND now() > end_time
                         THEN 'ended'
                     ELSE 'ok'
                 END AS window_status
             FROM assessments WHERE id = $1`,
            [id]
        );

        if (timeCheck.rowCount === 0) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        const { status, window_status } = timeCheck.rows[0];

        // Allow: active, published, OR scheduled-but-window-is-ok (start_time has passed)
        const statusAllowed =
            status === "active" ||
            status === "published" ||
            (status === "scheduled" && window_status === "ok");

        if (!statusAllowed) {
            return res.status(403).json({ message: "This assessment is not currently active" });
        }
        if (window_status === "not_started") {
            return res.status(403).json({ message: "This assessment has not started yet" });
        }
        if (window_status === "ended") {
            return res.status(403).json({ message: "This assessment has ended" });
        }
        // ─────────────────────────────────────────────────────────────────

        const questionOrder = await assessmentService.getOrCreateStudentQuestionOrder(
            req.orgPool,
            id,
            req.user.uid,        // JWT payload uses uid
            { userEmail: req.user.email }
        );

        return res.status(200).json({
            message: "Assessment started",
            questionOrder,
        });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Start assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/my
 * Student view — lists assessments they're invited to + open-to-all.
 */
async function getMyAssessments(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const result = await assessmentService.getMyAssessments(
            req.orgPool,
            req.user.uid,        // JWT payload uses uid
            req.query,           // filters (status, page, limit)
            req.user.email       // userEmail — for matching email-only invites
        );

        return res.status(200).json(result);
    } catch (err) {
        console.error("Get my assessments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/:id/take
 * Student view — get assessment questions in shuffled order (no correct answers).
 * Student must have called /start first.
 */
async function takeAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const data = await assessmentService.getAssessmentForStudent(
            req.orgPool,
            id,
            req.user.uid,        // JWT payload uses uid
            { userEmail: req.user.email }   // needed for email-only invite fallback
        );

        return res.status(200).json(data);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        console.error("Take assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/assessments/:id
 * Super Admin only — soft delete (set is_active = false).
 */
async function deleteAssessment(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const result = await req.orgPool.query(
            `UPDATE assessments SET is_active = false, status = 'archived', updated_at = now()
             WHERE id = $1 AND is_active = true
             RETURNING id, title, status`,
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Assessment not found" });
        }

        return res.status(200).json({ message: "Assessment deleted", assessment: result.rows[0] });
    } catch (err) {
        console.error("Delete assessment error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/assessments/:id/invitees
 * Remove an invitee by userId or email.
 */
async function removeInvitee(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, userId: paramUserId } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        // Support both:
        //   DELETE /invitees/:userId  (new — frontend passes userId in URL)
        //   DELETE /invitees          (legacy — frontend passes { userId, email } in body)
        //
        // Guard: treat the literal strings "null" / "undefined" as absent.
        // The frontend can inadvertently serialise a JS null/undefined to the
        // string "null" when building a URL like `/invitees/${userId}`.
        const rawUserId = paramUserId || req.body?.userId || null;
        const userId = rawUserId && rawUserId !== "null" && rawUserId !== "undefined"
            ? rawUserId
            : null;
        // Additionally validate the userId looks like a UUID before hitting Postgres
        if (userId && !UUID_REGEX.test(userId)) {
            return res.status(400).json({ message: "Invalid userId — must be a valid UUID" });
        }
        const email  = req.body?.email || null;

        if (!userId && !email) {
            return res.status(400).json({ message: "userId (URL param or body) or email is required" });
        }

        const removed = await assessmentService.removeInvitee(req.orgPool, id, { userId, email });
        if (!removed) {
            return res.status(404).json({ message: "Invitee not found" });
        }

        return res.status(200).json({ message: "Invitee removed", invitee: removed });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("Remove invitee error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/assessments/:id/invitees/:userId
 * Update invitee metadata (full_name, email).
 */
async function updateInvitee(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, userId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(userId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const updated = await assessmentService.updateInvitee(req.orgPool, id, userId, req.body);
        if (!updated) {
            return res.status(404).json({ message: "Invitee not found or nothing to update" });
        }

        return res.status(200).json({ message: "Invitee updated", invitee: updated });
    } catch (err) {
        console.error("Update invitee error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── Section CRUD ──────────────────────────────

/**
 * POST /api/org/assessments/:id/sections
 */
async function addSection(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { title } = req.body;
        if (!title) {
            return res.status(400).json({ message: "title is required" });
        }

        const section = await assessmentService.addSection(req.orgPool, id, req.body);
        return res.status(201).json({ message: "Section added", section });
    } catch (err) {
        console.error("Add section error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/:id/sections
 */
async function getSections(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const sections = await assessmentService.getSections(req.orgPool, id);
        return res.status(200).json({ sections });
    } catch (err) {
        console.error("Get sections error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/assessments/:id/sections/:sectionId
 */
async function updateSection(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, sectionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(sectionId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const section = await assessmentService.updateSection(req.orgPool, id, sectionId, req.body);
        if (!section) {
            return res.status(404).json({ message: "Section not found or nothing to update" });
        }

        return res.status(200).json({ message: "Section updated", section });
    } catch (err) {
        console.error("Update section error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/assessments/:id/sections/:sectionId
 */
async function deleteSection(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, sectionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(sectionId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const section = await assessmentService.deleteSection(req.orgPool, id, sectionId);
        if (!section) {
            return res.status(404).json({ message: "Section not found" });
        }

        return res.status(200).json({ message: "Section deleted", section });
    } catch (err) {
        console.error("Delete section error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ── Questions Management ──────────────────────

/**
 * POST /api/org/assessments/:id/questions
 */
async function addAssessmentQuestions(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const { questions } = req.body;
        if (!Array.isArray(questions) || questions.length === 0) {
            return res.status(400).json({ message: "questions array is required" });
        }

        const added = await assessmentService.addQuestions(req.orgPool, id, questions);
        return res.status(201).json({ message: `${added.length} question(s) added`, questions: added });
    } catch (err) {
        console.error("Add questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/org/assessments/:id/questions
 */
async function getAssessmentQuestions(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid assessment ID" });
        }

        const questions = await assessmentService.getAssessmentQuestions(req.orgPool, id);
        return res.status(200).json({ questions });
    } catch (err) {
        console.error("Get assessment questions error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PUT /api/org/assessments/:id/questions/:questionId
 */
async function updateAssessmentQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, questionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(questionId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const updated = await assessmentService.updateAssessmentQuestion(req.orgPool, id, questionId, req.body);
        if (!updated) {
            return res.status(404).json({ message: "Question not found in assessment or nothing to update" });
        }

        return res.status(200).json({ message: "Question updated", question: updated });
    } catch (err) {
        console.error("Update assessment question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * DELETE /api/org/assessments/:id/questions/:questionId
 */
async function removeAssessmentQuestion(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, questionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(questionId)) {
            return res.status(400).json({ message: "Invalid ID" });
        }

        const removed = await assessmentService.removeQuestion(req.orgPool, id, questionId);
        if (!removed) {
            return res.status(404).json({ message: "Question not found in assessment" });
        }

        return res.status(200).json({ message: "Question removed from assessment", question: removed });
    } catch (err) {
        console.error("Remove assessment question error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/org/assessments/:id/sections/:sectionId/questions
 * Used by the edit-assessment form to add question groups to a specific section.
 * Accepts: { questions: [{ question_id, marks, selection_mode, batch_id, ... }] }
 */
async function addSectionQuestions(req, res) {
    try {
        if (!requireOrgPool(req, res)) return;

        const { id, sectionId } = req.params;
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(sectionId)) {
            return res.status(400).json({ message: "Invalid assessment or section ID" });
        }

        const { questions } = req.body;
        if (!Array.isArray(questions) || questions.length === 0) {
            return res.status(400).json({ message: "questions array is required" });
        }

        const pool = req.orgPool;

        // Get current max display_order for this assessment so new Qs are appended
        const orderResult = await pool.query(
            `SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order
             FROM assessment_questions WHERE assessment_id = $1`,
            [id]
        );
        let nextOrder = orderResult.rows[0].next_order;

        const added = [];

        for (const group of questions) {
            const mode = (group.selection_mode || "CUSTOM").toUpperCase();

            // ── CUSTOM: individual hand-picked question IDs ──
            if (mode === "CUSTOM") {
                // The frontend sends either { question_id } directly or inside custom_questions[]
                const individualQs = group.custom_questions?.length
                    ? group.custom_questions
                    : (group.question_id ? [group] : []);

                for (const cq of individualQs) {
                    const qid = cq.question_id || cq.id;
                    if (!qid) continue;
                    const r = await pool.query(
                        `INSERT INTO assessment_questions
                            (assessment_id, section_id, question_id, question_type, display_order,
                             marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'custom')
                         ON CONFLICT DO NOTHING
                         RETURNING *`,
                        [
                            id, sectionId, qid,
                            cq.question_type || cq.type || "mcq",
                            nextOrder++,
                            cq.marks ?? group.marks ?? null,
                            null, null, null, false,
                        ]
                    );
                    if (r.rowCount > 0) added.push(r.rows[0]);
                }

            // ── BATCH: resolve batch_id → individual question rows ──
            } else if (mode === "BATCH" && group.batch_id) {
                const batchRows = await pool.query(
                    `SELECT id, type FROM questions
                     WHERE batch_id = $1 AND is_active = true`,
                    [group.batch_id]
                );
                if (batchRows.rowCount === 0) {
                    return res.status(400).json({
                        message: `No active questions found in batch ${group.batch_id}`,
                    });
                }
                for (const row of batchRows.rows) {
                    const r = await pool.query(
                        `INSERT INTO assessment_questions
                            (assessment_id, section_id, question_id, question_type, display_order,
                             marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'batch')
                         ON CONFLICT DO NOTHING
                         RETURNING *`,
                        [
                            id, sectionId, row.id,
                            row.type || "mcq",
                            nextOrder++,
                            group.marks ?? null,
                            null, null, null, false,
                        ]
                    );
                    if (r.rowCount > 0) added.push(r.rows[0]);
                }

            // ── RANDOM: pick N random questions from the question bank ──
            } else if (mode === "RANDOM") {
                const conditions = ["is_active = true", "is_reusable = true"];
                const params = [];
                let idx = 1;

                if (group.question_type) {
                    conditions.push(`type = $${idx++}`);
                    params.push(group.question_type.toLowerCase());
                }
                if (group.difficulty_level) {
                    conditions.push(`difficulty = $${idx++}`);
                    params.push(group.difficulty_level.toLowerCase());
                }
                if (group.subject_id) {
                    conditions.push(`subject_id = $${idx++}`);
                    params.push(group.subject_id);
                }

                const count = group.number_of_questions || 5;
                params.push(count);

                const randomRows = await pool.query(
                    `SELECT id, type FROM questions
                     WHERE ${conditions.join(" AND ")}
                     ORDER BY random() LIMIT $${idx}`,
                    params
                );

                if (randomRows.rowCount < count) {
                    return res.status(400).json({
                        message: `Not enough questions in bank. Requested ${count}, found ${randomRows.rowCount}`,
                    });
                }

                for (const row of randomRows.rows) {
                    const r = await pool.query(
                        `INSERT INTO assessment_questions
                            (assessment_id, section_id, question_id, question_type, display_order,
                             marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'random')
                         ON CONFLICT DO NOTHING
                         RETURNING *`,
                        [
                            id, sectionId, row.id,
                            row.type || "mcq",
                            nextOrder++,
                            group.marks ?? null,
                            null, null, null, false,
                        ]
                    );
                    if (r.rowCount > 0) added.push(r.rows[0]);
                }

            } else {
                console.warn("addSectionQuestions: unrecognized group", group);
            }
        }

        // Update the assessment's question_count cache if it has one
        await pool.query(
            `UPDATE assessments
             SET updated_at = now()
             WHERE id = $1`,
            [id]
        );

        return res.status(201).json({
            message: `${added.length} question(s) added`,
            questions: added,
        });
    } catch (err) {
        if (err.status) return res.status(err.status).json({ message: err.message });
        console.error("Add section questions error:", err.message, err.stack);
        return res.status(500).json({ message: "Internal server error" });
    }
}


module.exports = {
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
    addSectionQuestions,       // ← for POST /:id/sections/:sectionId/questions
    getAssessmentQuestions,
    updateAssessmentQuestion,
    removeAssessmentQuestion,
    startAssessment,
    getMyAssessments,
    takeAssessment,
    updateInvitee,
};
