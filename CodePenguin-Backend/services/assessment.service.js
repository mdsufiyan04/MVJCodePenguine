/**
 * assessment.service.js
 *
 * Full assessment CRUD for org-scoped databases.
 * Supports: create with sections + 2 question modes (RANDOM/CUSTOM),
 * invitee management, per-student question shuffling.
 *
 * All functions receive the org pool as the first argument.
 */

// ── Helpers ──────────────────────────────────

/**
 * Seeded pseudo-random number generator (Mulberry32).
 * Gives reproducible shuffles per student.
 */
function mulberry32(seed) {
    return function () {
        let t = (seed += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Fisher-Yates shuffle using a seeded RNG.
 */
function seededShuffle(array, seed) {
    const rng = mulberry32(seed);
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/**
 * Generate a numeric seed from a UUIDv7 string.
 *
 * Uses the first 12 hex chars (full 48-bit timestamp) for two reasons:
 * 1. Deterministic — same studentId always produces the same seed
 * 2. Bulk-import safe — using only 8 chars (32 bits) would collide for
 *    accounts created in the same millisecond (e.g. CSV import).
 *    12 chars = 48 bits = enough entropy even under bulk creation.
 */
function uuidToSeed(uuidv7) {
    const hex = uuidv7.replace(/-/g, "").slice(0, 12);
    const high = parseInt(hex.slice(0, 8), 16);
    const low = parseInt(hex.slice(8, 12), 16);
    return high * 0x10000 + low;
}


// ══════════════════════════════════════════════
//  Email-first invite resolver
// ══════════════════════════════════════════════

/**
 * Resolve all invite sources (individual, class, elective) into a flat array of
 * { email, full_name, user_id, source, source_id } objects.
 *
 * This is the single entry-point for all invite logic.
 * Callers pass the raw inputs; this function returns a unified list ready for INSERT.
 *
 * @param {object} client       - org DB client (pg transaction client or pool)
 * @param {object} globalPool   - global DB pool (for users.email lookup)
 * @param {object} options
 * @param {Array}  options.invitees     - [{ email, user_id?, full_name? }]
 * @param {Array}  options.class_ids   - [UUID, ...]
 * @param {Array}  options.elective_ids - [UUID, ...]
 * @returns {Array} [{ email, full_name, user_id, source, source_id }]
 */
async function resolveInviteesToEmails(client, globalPool, { invitees = [], class_ids = [], elective_ids = [] }, orgId = null) {
    const results = [];
    const seen = new Set(); // dedup by email (case-insensitive)

    const push = (item) => {
        const key = item.email.toLowerCase().trim();
        if (!seen.has(key)) {
            seen.add(key);
            results.push({ ...item, email: key });
        }
    };

    // ── 1. Individual invitees ────────────────────────────────────────────
    // Try to resolve user_id by email if the caller didn't supply one.
    // If the user doesn't exist yet (pre-login invite) user_id stays NULL —
    // email-only rows in assessment_invitees still grant access because both
    // the access middleware and getMyAssessments match on LOWER(email).
    // The user_id is backfilled when the student completes their profile on
    // first login (see auth.controller.js → completeProfile).
    for (const inv of invitees) {
        if (!inv.email) continue;
        const emailNorm = inv.email.toLowerCase().trim();
        let userId = inv.user_id || null;
        if (!userId) {
            const uRes = await globalPool.query(
                'SELECT id FROM users WHERE LOWER(email) = $1',
                [emailNorm]
            );
            if (uRes.rowCount > 0) userId = uRes.rows[0].id;
            // If not found → userId = NULL → stored as email-only invite
        }
        push({
            email:     emailNorm,
            full_name: inv.full_name || null,
            user_id:   userId,
            source:    'individual',
            source_id: null,
        });
    }

    // ── 2. Class students → look up emails from global DB ──────────────────
    // We store email only (user_id = NULL) — it gets backfilled at START time
    // when the student logs in and calls getOrCreateStudentQuestionOrder.
    for (const classId of class_ids) {
        const students = await client.query(
            `SELECT cs.student_id
             FROM class_students cs
             JOIN classes c ON c.id = cs.class_id
             WHERE cs.class_id = $1 AND c.is_active = true`,
            [classId]
        );
        const ids = students.rows.map((r) => r.student_id);
        if (ids.length === 0) continue;

        const users = await globalPool.query(
            `SELECT LOWER(u.email) AS email, u.name AS full_name
             FROM users u
             WHERE u.id = ANY($1::uuid[])`,
            [ids]
        );
        for (const u of users.rows) {
            if (!u.email) continue;
            push({
                email:     u.email,
                full_name: u.full_name || null,
                user_id:   null,          // backfilled at start time
                source:    'class',
                source_id: classId,
            });
        }
    }

    // ── 3. Elective students → email-only, same pattern as class ────────────
    for (const electiveId of elective_ids) {
        const students = await client.query(
            `SELECT es.student_id, es.full_name AS stored_name
             FROM elective_students es
             WHERE es.elective_id = $1`,
            [electiveId]
        );
        const ids = students.rows.map((r) => r.student_id);
        const nameMap = Object.fromEntries(
            students.rows.map((r) => [r.student_id, r.stored_name])
        );
        if (ids.length === 0) continue;

        const users = await globalPool.query(
            `SELECT u.id, LOWER(u.email) AS email
             FROM users u
             WHERE u.id = ANY($1::uuid[])`,
            [ids]
        );
        for (const u of users.rows) {
            if (!u.email) continue;
            push({
                email:     u.email,
                full_name: nameMap[u.id] || null,
                user_id:   null,          // backfilled at start time
                source:    'elective',
                source_id: electiveId,
            });
        }
    }
    // Note: org membership is granted via autoEnrollInOrg when the student
    // first logs in (auth.controller.js → verifyOtp / completeProfile).
    // No eager batch-insert needed here.

    return results;
}

// ══════════════════════════════════════════════
//  Public API
// ══════════════════════════════════════════════

/**
 * Create a full assessment with optional sections, questions (CUSTOM/RANDOM/BATCH), and invitees.
 * @param {object} pool        - org DB pool
 * @param {object} globalPool  - global DB pool (for email resolution from user_id)
 * @param {object} data        - request body
 * @param {string} createdBy   - user ID of creator
 * @param {object} caller      - { role, deptCode }
 */
async function createAssessment(pool, globalPool, data, createdBy, caller = {}) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        // ── 1. Insert assessment ──
        const aResult = await client.query(
            `INSERT INTO assessments (
                title, description, subject_id,
                start_time, end_time, duration_minutes,
                allow_back_and_forth, shuffle_questions, shuffle_options, is_open_to_all,
                enable_screen_recording, enable_video_recording, enable_audio_recording,
                negative_marking_enabled, default_negative_type, default_negative_value,
                status, created_by, questions_per_student, is_active, dept_id
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
             RETURNING *`,
            [
                data.title,
                data.description || null,
                data.subject_id || null,
                data.start_time || null,
                data.end_time || null,
                data.duration_minutes || null,
                data.allow_back_and_forth || false,
                data.shuffle_questions || false,
                data.shuffle_options || false,
                data.is_open_to_all || false,
                data.enable_screen_recording || false,
                data.enable_video_recording || false,
                data.enable_audio_recording || false,
                data.negative_marking_enabled || false,
                data.default_negative_type || "none",
                data.default_negative_value || 0,
                // Auto-activate: if status is "scheduled" but start time has already passed
                (() => {
                    const status = data.status || "draft";
                    if (status === "scheduled") {
                        if (data.start_time && new Date(data.start_time) <= new Date()) {
                            return "active";
                        }
                    }
                    return status;
                })(),
                createdBy,
                data.questions_per_student != null ? parseInt(data.questions_per_student) : null,
                true, // is_active
                // dept_id: stamped for admin/faculty (resolved from TEXT dept code → UUID); null for super_admin
                await (async () => {
                    if ((caller.role === 'admin' || caller.role === 'faculty') && caller.deptCode) {
                        const dRes = await client.query(
                            `SELECT id FROM departments WHERE code = $1 LIMIT 1`,
                            [caller.deptCode]
                        );
                        return dRes.rows[0]?.id || null;
                    }
                    return null;
                })(),
            ]
        );

        const assessment = aResult.rows[0];
        const assessmentId = assessment.id;

        // ── 2. Insert sections (if any) ──
        const sectionMap = {}; // client-side tempId → real UUID
        if (data.sections && data.sections.length > 0) {
            for (let i = 0; i < data.sections.length; i++) {
                const s = data.sections[i];
                const sResult = await client.query(
                    `INSERT INTO assessment_sections
                        (assessment_id, title, description, display_order, section_time_limit, negative_marking_enabled)
                     VALUES ($1, $2, $3, $4, $5, $6)
                     RETURNING id`,
                    [
                        assessmentId,
                        s.title,
                        s.description || null,
                        s.display_order != null ? s.display_order : i,
                        s.section_time_limit || null,
                        s.negative_marking_enabled != null ? s.negative_marking_enabled : null,
                    ]
                );
                sectionMap[s.temp_id || s.title] = sResult.rows[0].id;
            }
        }

        // ── 3. Process questions array ──
        let displayOrder = 0;

        if (data.questions && data.questions.length > 0) {
            for (const qGroup of data.questions) {
                const sectionId = qGroup.section_id
                    ? qGroup.section_id
                    : qGroup.section_ref
                        ? sectionMap[qGroup.section_ref]
                        : null;

                // ── 3-FLAT: detect flat format { question_id, marks, ... } ──
                // If the frontend sends a plain question object directly (not a group),
                // insert it as a custom question and skip the group logic.
                if (qGroup.question_id) {
                    await client.query(
                        `INSERT INTO assessment_questions
                            (assessment_id, section_id, question_id, question_type, display_order,
                             marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'custom')`,
                        [
                            assessmentId,
                            sectionId,
                            qGroup.question_id,
                            qGroup.question_type || qGroup.type || 'mcq',
                            qGroup.display_order != null ? qGroup.display_order : displayOrder,
                            qGroup.marks || null,
                            qGroup.negative_marking_enabled != null ? qGroup.negative_marking_enabled : null,
                            qGroup.negative_marking_type || null,
                            qGroup.negative_value || null,
                            qGroup.partial_marking || false,
                        ]
                    );
                    displayOrder++;
                    continue; // skip group-mode logic below
                }

                const selectionMode = (qGroup.selection_mode || "CUSTOM").toUpperCase();

                // ── 3a. RANDOM: pick from question bank ──
                if (selectionMode === "RANDOM") {
                    const conditions = [];
                    const params = [];
                    let idx = 1;

                    conditions.push(`is_active = true`);
                    conditions.push(`is_reusable = true`);

                    if (qGroup.question_type) {
                        conditions.push(`type = $${idx++}`);
                        params.push(qGroup.question_type.toLowerCase());
                    }
                    if (qGroup.difficulty_level) {
                        conditions.push(`difficulty = $${idx++}`);
                        params.push(qGroup.difficulty_level.toLowerCase());
                    }
                    if (qGroup.subject_id) {
                        conditions.push(`subject_id = $${idx++}`);
                        params.push(qGroup.subject_id);
                    }
                    if (qGroup.category) {
                        conditions.push(`topic ILIKE $${idx++}`);
                        params.push(`%${qGroup.category}%`);
                    }

                    const count = qGroup.number_of_questions || 5;
                    params.push(count);

                    const randomResult = await client.query(
                        `SELECT id FROM questions
                         WHERE ${conditions.join(" AND ")}
                         ORDER BY random()
                         LIMIT $${idx}`,
                        params
                    );

                    if (randomResult.rowCount < count) {
                        throw {
                            status: 400,
                            message: `Not enough questions in bank. Requested ${count}, found ${randomResult.rowCount}`,
                        };
                    }

                    for (const row of randomResult.rows) {
                        await client.query(
                            `INSERT INTO assessment_questions
                                (assessment_id, section_id, question_id, question_type, display_order,
                                 marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'random')`,
                            [
                                assessmentId,
                                sectionId,
                                row.id,
                                'mcq',
                                displayOrder++,
                                qGroup.marks || null,
                                qGroup.negative_marking_enabled != null ? qGroup.negative_marking_enabled : null,
                                qGroup.negative_marking_type || null,
                                qGroup.negative_value || null,
                                qGroup.partial_marking || false,
                            ]
                        );
                    }
                }

                // ── 3b. CUSTOM: pick specific question IDs ──
                if (selectionMode === "CUSTOM" && qGroup.custom_questions) {
                    for (const cq of qGroup.custom_questions) {
                        await client.query(
                            `INSERT INTO assessment_questions
                                (assessment_id, section_id, question_id, question_type, display_order,
                                 marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'custom')`,
                            [
                                assessmentId,
                                sectionId,
                                cq.question_id,
                                cq.question_type || 'mcq',
                                displayOrder++,
                                cq.marks || null,
                                cq.negative_marking_enabled != null ? cq.negative_marking_enabled : null,
                                cq.negative_marking_type || null,
                                cq.negative_value || null,
                                cq.partial_marking || false,
                            ]
                        );
                    }
                }

                // ── 3c. BATCH: add all questions from a batch ──
                if (selectionMode === "BATCH" && qGroup.batch_id) {
                    const batchResult = await client.query(
                        `SELECT id FROM questions
                         WHERE batch_id = $1 AND is_active = true`,
                        [qGroup.batch_id]
                    );

                    if (batchResult.rowCount === 0) {
                        throw {
                            status: 400,
                            message: `No active questions found in batch ${qGroup.batch_id}`,
                        };
                    }

                    for (const row of batchResult.rows) {
                        await client.query(
                            `INSERT INTO assessment_questions
                                (assessment_id, section_id, question_id, question_type, display_order,
                                 marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
                             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'batch')`,
                            [
                                assessmentId,
                                sectionId,
                                row.id,
                                'mcq',
                                displayOrder++,
                                qGroup.marks || null,
                                qGroup.negative_marking_enabled != null ? qGroup.negative_marking_enabled : null,
                                qGroup.negative_marking_type || null,
                                qGroup.negative_value || null,
                                qGroup.partial_marking || false,
                            ]
                        );
                    }
                }

            }
        }

        // ── 4 & 5. Resolve all invite sources (individual + class + elective) → emails → insert ──
        // resolveInviteesToEmails() handles dedup, global DB email lookups, and returns a flat list.
        // ON CONFLICT DO NOTHING ensures no duplicates even across sources.
        const resolved = await resolveInviteesToEmails(client, globalPool, {
            invitees:     data.invitees     || [],
            class_ids:    data.class_ids    || [],
            elective_ids: data.elective_ids || [],
        }, caller.orgId || null);   // pass orgId for eager membership grant

        for (const inv of resolved) {
            await client.query(
                `INSERT INTO assessment_invitees
                    (assessment_id, email, user_id, full_name, source, source_id, status)
                 VALUES ($1, $2, $3, $4, $5, $6, 'invited')
                 ON CONFLICT (assessment_id, LOWER(email)) WHERE email IS NOT NULL DO NOTHING`,
                [assessmentId, inv.email, inv.user_id, inv.full_name, inv.source, inv.source_id]
            );
        }

        // ── 5b. Record class/elective links for admin UI (display only, not access control) ──
        for (const classId of (data.class_ids || [])) {
            await client.query(
                `INSERT INTO class_assessments (class_id, assessment_id)
                 VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [classId, assessmentId]
            );
        }
        for (const electiveId of (data.elective_ids || [])) {
            await client.query(
                `INSERT INTO elective_assessments (elective_id, assessment_id)
                 VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [electiveId, assessmentId]
            );
        }

        // ── 6. Validate questions_per_student against pool size ──
        // Only validate when questions were added inline. If displayOrder is 0,
        // questions will be added later via the /questions endpoint.
        if (data.questions_per_student != null && displayOrder > 0) {
            const qps = parseInt(data.questions_per_student);
            if (qps > displayOrder) {
                throw {
                    status: 400,
                    message: `questions_per_student (${qps}) must be less than or equal to total questions in pool (${displayOrder})`,
                };
            }
            if (qps < 1) {
                throw {
                    status: 400,
                    message: `questions_per_student must be at least 1`,
                };
            }
        }

        await client.query("COMMIT");

        // Return full assessment with counts
        assessment.question_count  = displayOrder;
        assessment.invitee_count   = resolved.length;
        assessment.class_count     = (data.class_ids    || []).length;
        assessment.elective_count  = (data.elective_ids || []).length;

        return assessment;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

/**
 * List assessments with role-based scoping + filters + pagination.
 *
 * caller: { role, userId, orgId, deptCode, globalPool }
 *   faculty     → only their own assessments (created_by = userId)
 *   admin       → dept-scoped: own dept_id + SA assessments class-assigned to their dept
 *   super_admin → all assessments; optional ?creatorId= / ?creatorRole= filters
 */
async function getAssessments(pool, filters = {}, caller = {}) {
    const { status, search, page = 1, limit = 20, includeInactive = false, creatorId } = filters;
    const { role, userId, globalPool } = caller;

    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const conditions = [];
    const params = [];
    let idx = 1;

    if (!includeInactive && status && status !== 'archived') {
        conditions.push(`a.is_active = true`);
    }

    // ── Role-based scoping ──────────────────────────────────
    if (role === 'faculty') {
        // Faculty: only see their own assessments
        conditions.push(`a.created_by = $${idx++}`);
        params.push(userId);
    } else if (role === 'admin') {
        // Admin: see assessments for their department:
        //   (a) dept_id matches their dept (admin/faculty-created assessments)
        //   (b) dept_id IS NULL (SA-created) but class-assigned to their dept's classes
        if (!caller.deptCode) {
            // No dept set — return nothing
            conditions.push('1=0');
        } else {
            const resolvedCreatorId = creatorId === 'self' ? userId : creatorId;

            if (filters.creatorRole === 'super_admin' && globalPool && caller.orgId) {
                // Only SA-created assessments that are class-assigned to this admin's dept
                const saResult = await globalPool.query(
                    `SELECT user_id FROM organization_members
                     WHERE organization_id = $1 AND role = 'super_admin' AND is_active = true`,
                    [caller.orgId]
                );
                const saIds = saResult.rows.map(r => r.user_id);
                if (saIds.length > 0) {
                    const saPlaceholders = saIds.map((_, i) => `$${idx + i}`).join(', ');
                    conditions.push(
                        `(a.created_by IN (${saPlaceholders})
                          AND EXISTS (
                            SELECT 1 FROM class_assessments ca
                            JOIN classes c ON c.id = ca.class_id
                            WHERE ca.assessment_id = a.id AND c.dept_code = $${idx + saIds.length}
                          )
                        )`
                    );
                    params.push(...saIds, caller.deptCode);
                    idx += saIds.length + 1;
                } else {
                    conditions.push('1=0');
                }
            } else if (resolvedCreatorId) {
                // Specific creator within their dept
                conditions.push(
                    `(a.created_by = $${idx} AND (
                        a.dept_id = (SELECT id FROM departments WHERE code = $${idx + 1} LIMIT 1)
                        OR (a.dept_id IS NULL AND EXISTS (
                            SELECT 1 FROM class_assessments ca
                            JOIN classes c ON c.id = ca.class_id
                            WHERE ca.assessment_id = a.id AND c.dept_code = $${idx + 2}
                        ))
                    ))`
                );
                params.push(resolvedCreatorId, caller.deptCode, caller.deptCode);
                idx += 3;
            } else {
                // Default: all assessments visible to this admin's dept
                conditions.push(
                    `(
                        a.dept_id = (SELECT id FROM departments WHERE code = $${idx} LIMIT 1)
                        OR (a.dept_id IS NULL AND EXISTS (
                            SELECT 1 FROM class_assessments ca
                            JOIN classes c ON c.id = ca.class_id
                            WHERE ca.assessment_id = a.id AND c.dept_code = $${idx + 1}
                        ))
                    )`
                );
                params.push(caller.deptCode, caller.deptCode);
                idx += 2;
            }
        }
    } else {
        // super_admin (and legacy no-role): see all org assessments by default
        const resolvedCreatorId = creatorId === 'self' ? userId : creatorId;

        if (filters.creatorRole === 'super_admin' && globalPool && caller.orgId) {
            const saResult = await globalPool.query(
                `SELECT user_id FROM organization_members
                 WHERE organization_id = $1 AND role = 'super_admin' AND is_active = true`,
                [caller.orgId]
            );
            const saIds = saResult.rows.map(r => r.user_id);
            if (saIds.length > 0) {
                const placeholders = saIds.map((_, i) => `$${idx + i}`).join(', ');
                conditions.push(`a.created_by IN (${placeholders})`);
                params.push(...saIds);
                idx += saIds.length;
            } else {
                conditions.push('1=0');
            }
        } else if (resolvedCreatorId) {
            conditions.push(`a.created_by = $${idx++}`);
            params.push(resolvedCreatorId);
        }
    }
    // legacy (no role): no extra filter

    // ── Regular filters ────────────────────────────────────────
    // For 'completed' filter: match active assessments whose end_time has passed
    if (status === 'completed') {
        conditions.push(`a.status = 'active' AND a.end_time IS NOT NULL AND a.end_time < now()`);
    } else if (status === 'active') {
        conditions.push(`a.status IN ('active', 'scheduled') AND (a.end_time IS NULL OR a.end_time >= now())`);
    } else if (status) {
        conditions.push(`a.status = $${idx++}`);
        params.push(status);
    }

    if (search) {
        conditions.push(`(a.title ILIKE $${idx} OR a.description ILIKE $${idx})`);
        params.push(`%${search}%`);
        idx++;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
        `SELECT COUNT(*) FROM assessments a ${where}`,
        params
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
        `SELECT a.*,
                s.display_name AS subject_name,
                (SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS question_count,
                (SELECT COUNT(*) FROM assessment_invitees ai WHERE ai.assessment_id = a.id) AS invitee_count,
                CASE
                    WHEN a.status IN ('active','scheduled') AND a.end_time IS NOT NULL AND a.end_time < now()
                        THEN 'completed'
                    WHEN a.status = 'scheduled'
                        THEN 'active'
                    ELSE a.status
                END AS status
         FROM assessments a
         LEFT JOIN subjects s ON s.id = a.subject_id
         ${where}
         ORDER BY a.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, safeLimit, offset]
    );

    // ── Enrich with creator name from global DB ─────────────────
    const creatorIds = [...new Set(result.rows.map(r => r.created_by).filter(Boolean))];
    const creatorMap = {};
    if (creatorIds.length > 0 && globalPool) {
        const placeholders = creatorIds.map((_, i) => `$${i + 1}`).join(', ');
        const creatorResult = await globalPool.query(
            `SELECT id, name, email FROM users WHERE id = ANY(ARRAY[${placeholders}]::uuid[])`,
            creatorIds
        );
        for (const u of creatorResult.rows) {
            creatorMap[u.id] = { name: u.name, email: u.email };
        }
    }

    return {
        data: result.rows.map(r => ({
            ...r,
            creatorName:  creatorMap[r.created_by]?.name  || null,
            creatorEmail: creatorMap[r.created_by]?.email || null,
        })),
        total,
        page: safePage,
        limit: safeLimit,
    };
}


/**
 * Get full assessment details by ID — includes sections, questions (with type-specific data), and invitees.
 */
async function getAssessmentById(pool, id) {
    // Fetch assessment
    const aResult = await pool.query(
        `SELECT a.*,
                s.display_name AS subject_name,
                CASE
                    WHEN a.status IN ('active','scheduled') AND a.end_time IS NOT NULL AND a.end_time < now()
                        THEN 'completed'
                    WHEN a.status = 'scheduled'
                        THEN 'active'
                    ELSE a.status
                END AS status
         FROM assessments a
         LEFT JOIN subjects s ON s.id = a.subject_id
         WHERE a.id = $1`,
        [id]
    );

    if (aResult.rowCount === 0) return null;

    const assessment = aResult.rows[0];

    // Fetch sections
    const secResult = await pool.query(
        `SELECT * FROM assessment_sections WHERE assessment_id = $1 ORDER BY display_order`,
        [id]
    );
    assessment.sections = secResult.rows;

    // Fetch questions with full details
    const qResult = await pool.query(
        `SELECT aq.*, q.type, q.title, q.description, q.difficulty, q.tags, q.topic,
                q.default_marks, q.default_negative_marks, q.default_negative_type
         FROM assessment_questions aq
         JOIN questions q ON q.id = aq.question_id
         WHERE aq.assessment_id = $1
         ORDER BY aq.display_order`,
        [id]
    );

    // Enrich MCQ questions with options
    for (const q of qResult.rows) {
        if (q.type === "mcq") {
            const detailResult = await pool.query(
                `SELECT * FROM question_mcq_details WHERE question_id = $1`,
                [q.question_id]
            );
            q.mcqDetails = detailResult.rows[0] || null;

            const optResult = await pool.query(
                `SELECT id, option_text, is_correct, display_order
                 FROM question_mcq_options
                 WHERE question_id = $1
                 ORDER BY display_order`,
                [q.question_id]
            );
            q.options = optResult.rows;
        }

        if (["coding", "output_based", "debugging", "sql_query"].includes(q.type)) {
            const codeResult = await pool.query(
                `SELECT * FROM question_code_details WHERE question_id = $1`,
                [q.question_id]
            );
            q.codeDetails = codeResult.rows[0] || null;
        }

        if (["short_descriptive", "long_descriptive"].includes(q.type)) {
            const descResult = await pool.query(
                `SELECT * FROM question_descriptive_details WHERE question_id = $1`,
                [q.question_id]
            );
            q.descriptiveDetails = descResult.rows[0] || null;
        }
    }

    assessment.questions = qResult.rows;

    // Fetch invitees
    const invResult = await pool.query(
        `SELECT * FROM assessment_invitees WHERE assessment_id = $1 ORDER BY invited_at`,
        [id]
    );
    assessment.invitees = invResult.rows;

    // Note: class assignments are org-scoped (class_assessments table).
    // Global assessments don't have class assignments.
    assessment.assignedClasses = [];

    // Fetch assigned electives
    try {
        const electiveResult = await pool.query(
            `SELECT ea.elective_id, ea.assigned_at, e.name, e.code
             FROM elective_assessments ea
             JOIN electives e ON e.id = ea.elective_id
             WHERE ea.assessment_id = $1
             ORDER BY ea.assigned_at`,
            [id]
        );
        assessment.assignedElectives = electiveResult.rows;
    } catch (_) {
        assessment.assignedElectives = [];
    }

    return assessment;
}

/**
 * Update assessment metadata (not questions — use dedicated endpoints for that).
 */
async function updateAssessment(pool, id, data) {
    const allowed = [
        "title", "description", "subject_id",
        "start_time", "end_time", "duration_minutes",
        "allow_back_and_forth", "shuffle_questions", "shuffle_options", "is_open_to_all",
        "enable_screen_recording", "enable_video_recording", "enable_audio_recording",
        "negative_marking_enabled", "default_negative_type", "default_negative_value",
        "status",
        "questions_per_student",
    ];

    const setClauses = [];
    const params = [];
    let idx = 1;

    for (const col of allowed) {
        if (data[col] !== undefined) {
            setClauses.push(`${col} = $${idx++}`);
            params.push(data[col]);
        }
    }

    if (setClauses.length === 0) return null;

    setClauses.push("updated_at = now()");
    params.push(id);

    const result = await pool.query(
        `UPDATE assessments SET ${setClauses.join(", ")}
         WHERE id = $${idx} AND is_active = true
         RETURNING *`,
        params
    );

    return result.rows[0] || null;
}

/**
 * Publish an assessment (set status to scheduled or active).
 * Only allowed from 'draft' or 'scheduled' status.
 * - If start_time is in the future → 'scheduled'
 * - Otherwise → 'active'
 * Returns null if the assessment is not in a publishable state.
 */
async function publishAssessment(pool, id) {
    // First check current status — refuse if already active/completed/archived
    const check = await pool.query(
        `SELECT status, start_time FROM assessments WHERE id = $1`,
        [id]
    );
    const row = check.rows[0];
    if (!row) return null;
    if (!['draft', 'scheduled'].includes(row.status)) {
        // Already published or archived — return as-is without updating
        return { ...row, _alreadyPublished: true };
    }

    // Determine target status based on start_time
    const targetStatus = (row.start_time && new Date(row.start_time) > new Date())
        ? 'scheduled'
        : 'active';

    const result = await pool.query(
        `UPDATE assessments
         SET status = $2::assessment_status,
             is_active = true,
             updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [id, targetStatus]
    );
    return result.rows[0] || null;
}

/**
 * Archive an assessment (soft close — keeps is_active = true).
 */
async function archiveAssessment(pool, id) {
    const result = await pool.query(
        `UPDATE assessments
         SET status = 'archived', updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [id]
    );
    return result.rows[0] || null;
}

/**
 * Restore an archived/deleted assessment back to draft.
 * Re-activates is_active and resets status to draft.
 */
async function restoreAssessment(pool, id) {
    const result = await pool.query(
        `UPDATE assessments
         SET status = 'draft', is_active = true, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [id]
    );
    return result.rows[0] || null;
}

/**
 * Add invitees to an assessment.
 * Accepts any mix of: individual emails, class_ids, elective_ids.
 * Email is the canonical identity. ON CONFLICT DO NOTHING deduplicates automatically.
 *
 * @param {object} pool        - org DB pool
 * @param {object} globalPool  - global DB pool (for class/elective email resolution)
 * @param {string} assessmentId
 * @param {object} sources     - { invitees?, class_ids?, elective_ids? }
 */
async function addInvitees(pool, globalPool, assessmentId, { invitees = [], class_ids = [], elective_ids = [] } = {}, orgId = null) {
    const resolved = await resolveInviteesToEmails(pool, globalPool, { invitees, class_ids, elective_ids }, orgId);

    const added = [];
    for (const inv of resolved) {
        const result = await pool.query(
            `INSERT INTO assessment_invitees
                (assessment_id, email, user_id, full_name, source, source_id, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'invited')
             ON CONFLICT (assessment_id, LOWER(email)) WHERE email IS NOT NULL DO NOTHING
             RETURNING *`,
            [assessmentId, inv.email, inv.user_id, inv.full_name, inv.source, inv.source_id]
        );
        if (result.rowCount > 0) added.push(result.rows[0]);
    }
    return added;
}


/**
 * Remove an invitee from an assessment.
 * Can remove by userId or email.
 */
async function removeInvitee(pool, assessmentId, identifier) {
    const { userId, email } = identifier;

    let result;
    if (userId) {
        // First try deleting by the invitee row primary key —
        // the frontend sends inv.id (row PK) for email-only invitees.
        result = await pool.query(
            `DELETE FROM assessment_invitees
             WHERE assessment_id = $1 AND id = $2
             RETURNING *`,
            [assessmentId, userId]
        );

        // If nothing was deleted, fall back to matching by user_id column
        // (for user-linked invitees the frontend may pass user_id directly).
        if (result.rowCount === 0) {
            result = await pool.query(
                `DELETE FROM assessment_invitees
                 WHERE assessment_id = $1 AND user_id = $2
                 RETURNING *`,
                [assessmentId, userId]
            );
        }
    } else if (email) {
        result = await pool.query(
            `DELETE FROM assessment_invitees
             WHERE assessment_id = $1 AND email = $2
             RETURNING *`,
            [assessmentId, email.toLowerCase().trim()]
        );
    } else {
        throw { status: 400, message: "userId or email is required to remove invitee" };
    }

    return result.rows[0] || null;
}

/**
 * Get invitees for an assessment.
 */
async function getInvitees(pool, assessmentId, filters = {}) {
    const { status, page = 1, limit = 50 } = filters;

    const safeLimit = Math.min(Math.max(parseInt(limit) || 50, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const conditions = [`ai.assessment_id = $1`];
    const params = [assessmentId];
    let idx = 2;

    if (status) {
        conditions.push(`ai.status = $${idx++}`);
        params.push(status);
    }

    const where = `WHERE ${conditions.join(" AND ")}`;

    const countResult = await pool.query(
        `SELECT COUNT(*) FROM assessment_invitees ai ${where}`,
        params
    );

    // Join with class_students → classes AND elective_students → electives
    // so each invitee row includes the class/elective they belong to.
    const result = await pool.query(
        `SELECT ai.*,
                c.id          AS class_id,
                c.dept_code   AS class_dept_code,
                c.semester    AS class_semester,
                c.section     AS class_section,
                e.id          AS elective_id,
                e.name        AS elective_name
         FROM assessment_invitees ai
         LEFT JOIN class_students cs ON cs.student_id = ai.user_id
         LEFT JOIN classes c         ON c.id = cs.class_id
         LEFT JOIN elective_students es ON es.student_id = ai.user_id
         LEFT JOIN electives e          ON e.id = es.elective_id
         ${where}
         ORDER BY ai.invited_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, safeLimit, offset]
    );

    // A student may belong to multiple classes/electives via source column — deduplicate by email.
    const inviteeMap = new Map();
    for (const row of result.rows) {
        // Email is always present (canonical identity). Use it as the dedup key.
        const key = row.email ? row.email.toLowerCase() : row.user_id;
        if (!inviteeMap.has(key)) {
            const { class_id, class_dept_code, class_semester, class_section,
                    elective_id, elective_name, ...invitee } = row;
            invitee.classes = [];
            inviteeMap.set(key, invitee);
        }
        const inv = inviteeMap.get(key);
        if (row.class_id && !inv.classes.find(cl => cl.id === row.class_id)) {
            inv.classes.push({
                id: row.class_id,
                type: "class",
                name: `${row.class_dept_code} Sem${row.class_semester} ${row.class_section}`,
                dept_code: row.class_dept_code,
                semester: row.class_semester,
                section: row.class_section,
            });
        }
        if (row.elective_id && !inv.classes.find(cl => cl.id === row.elective_id)) {
            inv.classes.push({
                id: row.elective_id,
                type: "elective",
                name: row.elective_name,
            });
        }
    }

    return {
        data: Array.from(inviteeMap.values()),
        total: parseInt(countResult.rows[0].count),
        page: safePage,
        limit: safeLimit,
    };
}

/**
 * Update invitee metadata (full_name, email, status).
 */
async function updateInvitee(pool, assessmentId, userId, data) {
    const allowed = ["full_name", "email", "status"];

    const setClauses = [];
    const params = [];
    let idx = 1;

    for (const col of allowed) {
        if (data[col] !== undefined) {
            setClauses.push(`${col} = $${idx++}`);
            params.push(col === "email" && data[col] ? data[col].toLowerCase().trim() : data[col]);
        }
    }

    if (setClauses.length === 0) return null;

    params.push(assessmentId, userId);

    const result = await pool.query(
        `UPDATE assessment_invitees SET ${setClauses.join(", ")}
         WHERE assessment_id = $${idx++} AND user_id = $${idx}
         RETURNING *`,
        params
    );

    return result.rows[0] || null;
}

// ══════════════════════════════════════════════
//  SECTION CRUD
// ══════════════════════════════════════════════

/**
 * Add a section to an existing assessment.
 */
async function addSection(pool, assessmentId, data) {
    // Get the next display_order
    const orderResult = await pool.query(
        `SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order
         FROM assessment_sections WHERE assessment_id = $1`,
        [assessmentId]
    );
    const nextOrder = orderResult.rows[0].next_order;

    const result = await pool.query(
        `INSERT INTO assessment_sections
            (assessment_id, title, description, display_order, section_time_limit, negative_marking_enabled)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
            assessmentId,
            data.title,
            data.description || null,
            data.display_order != null ? data.display_order : nextOrder,
            data.section_time_limit || null,
            data.negative_marking_enabled != null ? data.negative_marking_enabled : null,
        ]
    );

    return result.rows[0];
}

/**
 * Update a section of an assessment.
 */
async function updateSection(pool, assessmentId, sectionId, data) {
    const allowed = ["title", "description", "display_order", "section_time_limit", "negative_marking_enabled"];

    const setClauses = [];
    const params = [];
    let idx = 1;

    for (const col of allowed) {
        if (data[col] !== undefined) {
            setClauses.push(`${col} = $${idx++}`);
            params.push(data[col]);
        }
    }

    if (setClauses.length === 0) return null;

    params.push(assessmentId, sectionId);

    const result = await pool.query(
        `UPDATE assessment_sections SET ${setClauses.join(", ")}
         WHERE assessment_id = $${idx++} AND id = $${idx}
         RETURNING *`,
        params
    );

    return result.rows[0] || null;
}

/**
 * Delete a section from an assessment.
 * Questions in this section will have section_id set to NULL (ON DELETE SET NULL).
 */
async function deleteSection(pool, assessmentId, sectionId) {
    const result = await pool.query(
        `DELETE FROM assessment_sections
         WHERE assessment_id = $1 AND id = $2
         RETURNING *`,
        [assessmentId, sectionId]
    );
    return result.rows[0] || null;
}

/**
 * Get all sections for an assessment.
 */
async function getSections(pool, assessmentId) {
    const result = await pool.query(
        `SELECT * FROM assessment_sections
         WHERE assessment_id = $1
         ORDER BY display_order`,
        [assessmentId]
    );
    return result.rows;
}

// ══════════════════════════════════════════════
//  ASSESSMENT QUESTION MANAGEMENT
// ══════════════════════════════════════════════

/**
 * Add questions to an existing assessment.
 * Accepts an array of { question_id, section_id?, marks?, negative_marking_enabled?, ... }
 */
async function addQuestions(pool, assessmentId, questions) {
    // Get the next display_order
    const orderResult = await pool.query(
        `SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order
         FROM assessment_questions WHERE assessment_id = $1`,
        [assessmentId]
    );
    let nextOrder = orderResult.rows[0].next_order;

    const added = [];
    for (const q of questions) {
        const result = await pool.query(
            `INSERT INTO assessment_questions
                (assessment_id, section_id, question_id, question_type, display_order,
                 marks, negative_marking_enabled, negative_marking_type, negative_value, partial_marking, source)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             ON CONFLICT DO NOTHING
             RETURNING *`,
            [
                assessmentId,
                q.section_id || null,
                q.question_id,
                q.question_type || q.type || 'mcq',   // default to mcq for org bank questions
                q.display_order != null ? q.display_order : nextOrder++,
                q.marks || null,
                q.negative_marking_enabled != null ? q.negative_marking_enabled : null,
                q.negative_marking_type || null,
                q.negative_value || null,
                q.partial_marking || false,
                q.source || 'custom',
            ]
        );
        if (result.rowCount > 0) added.push(result.rows[0]);
    }
    return added;
}

/**
 * Remove a question from an assessment.
 */
async function removeQuestion(pool, assessmentId, questionId) {
    const result = await pool.query(
        `DELETE FROM assessment_questions
         WHERE assessment_id = $1 AND question_id = $2
         RETURNING *`,
        [assessmentId, questionId]
    );
    return result.rows[0] || null;
}

/**
 * Update a question's properties within an assessment (marks, section, display order, etc.)
 */
async function updateAssessmentQuestion(pool, assessmentId, questionId, data) {
    const allowed = ["section_id", "display_order", "marks", "negative_marking_enabled", "negative_marking_type", "negative_value", "partial_marking"];

    const setClauses = [];
    const params = [];
    let idx = 1;

    for (const col of allowed) {
        if (data[col] !== undefined) {
            setClauses.push(`${col} = $${idx++}`);
            params.push(data[col]);
        }
    }

    if (setClauses.length === 0) return null;

    params.push(assessmentId, questionId);

    const result = await pool.query(
        `UPDATE assessment_questions SET ${setClauses.join(", ")}
         WHERE assessment_id = $${idx++} AND question_id = $${idx}
         RETURNING *`,
        params
    );

    return result.rows[0] || null;
}

/**
 * Get all questions for an assessment (admin view — includes correct answers).
 */
async function getAssessmentQuestions(pool, assessmentId) {
    const result = await pool.query(
        `SELECT aq.*, q.type, q.title, q.description, q.difficulty, q.tags, q.topic,
                q.default_marks, q.default_negative_marks
         FROM assessment_questions aq
         JOIN questions q ON q.id = aq.question_id
         WHERE aq.assessment_id = $1
         ORDER BY aq.display_order`,
        [assessmentId]
    );
    return result.rows;
}

// ══════════════════════════════════════════════
//  STUDENT FLOWS
// ══════════════════════════════════════════════

/**
 * Generate (or retrieve) a shuffled question order for a student starting an assessment.
 * This is the anti-cheat randomization feature.
 */
async function getOrCreateStudentQuestionOrder(pool, assessmentId, userId, options = {}) {
    const { skipClassCheck = false, userEmail = null } = options;
    const safeEmail = userEmail ? userEmail.toLowerCase().trim() : null;

    // ── 1. Look up invitee by email (email is the canonical identity) ──
    // If safeEmail is missing (edge case), fall back to user_id lookup.
    let existing;
    if (safeEmail) {
        existing = await pool.query(
            `SELECT id, question_order, option_seed, status, started_at
             FROM assessment_invitees
             WHERE assessment_id = $1 AND LOWER(email) = $2`,
            [assessmentId, safeEmail]
        );
    } else {
        existing = await pool.query(
            `SELECT id, question_order, option_seed, status, started_at
             FROM assessment_invitees
             WHERE assessment_id = $1 AND user_id = $2`,
            [assessmentId, userId]
        );
    }

    // ── 2. Attach user_id to the row (once) so submissions JOIN works ──
    if (existing.rowCount > 0 && userId) {
        // Only update if user_id is not already set
        const existingUserId = existing.rows[0].user_id;
        if (!existingUserId) {
            await pool.query(
                `UPDATE assessment_invitees SET user_id = $1
                 WHERE assessment_id = $2 AND LOWER(email) = $3`,
                [userId, assessmentId, safeEmail || '']
            );
        }
    }

    // Check assessment is active
    const aResult = await pool.query(
        `SELECT status, is_active, is_open_to_all, start_time FROM assessments WHERE id = $1`,
        [assessmentId]
    );


    if (aResult.rowCount === 0) {
        throw { status: 404, message: "Assessment not found" };
    }

    const assessment = aResult.rows[0];

    // Allow: status='active' OR (status='scheduled' but start_time is in the past → effective active)
    const effectivelyActive =
        assessment.status === "active" ||
        (assessment.status === "scheduled" &&
            assessment.start_time != null &&
            new Date(assessment.start_time) <= new Date());

    if (!assessment.is_active || !effectivelyActive) {
        throw { status: 400, message: "Assessment is not currently active" };
    }


    // ── 3. Access check ───────────────────────────────────────────────────────
    // Priority:  (a) direct invite in assessment_invitees
    //            (b) enrolled in an elective that has this assessment  ← NEW
    //            (c) assessment is open to all
    if (existing.rowCount === 0) {
        // (b) Elective check — mirrors the JOIN in getMyAssessments
        const electiveCheck = userId ? await pool.query(
            `SELECT 1
             FROM elective_assessments ea
             JOIN elective_students   es ON es.elective_id = ea.elective_id
             WHERE ea.assessment_id = $1
               AND es.student_id   = $2
             LIMIT 1`,
            [assessmentId, userId]
        ) : { rowCount: 0 };

        if (assessment.is_open_to_all || electiveCheck.rowCount > 0) {
            // JIT-invite: create the assessment_invitees row so all subsequent
            // calls (requireInProgress, /take, /answer, /submit) find it.
            await pool.query(
                `INSERT INTO assessment_invitees
                     (assessment_id, email, user_id, source, status)
                 VALUES ($1, $2, $3, 'elective', 'invited')
                 ON CONFLICT (assessment_id, user_id) WHERE user_id IS NOT NULL DO NOTHING`,
                [assessmentId, safeEmail || '', userId]
            );
        } else {
            throw { status: 403, message: "You are not invited to this assessment" };
        }
    } else if (existing.rows[0].question_order) {
        // Already started — return existing order
        return existing.rows[0].question_order;
    }

    // Generate a new shuffled order
    const qResult = await pool.query(
        `SELECT question_id FROM assessment_questions
         WHERE assessment_id = $1
         ORDER BY display_order`,
        [assessmentId]
    );

    const questionIds = qResult.rows.map(r => r.question_id);

    if (questionIds.length === 0) {
        throw { status: 400, message: "Assessment has no questions" };
    }

    // Check if assessment wants shuffling + pool subset
    const shuffleResult = await pool.query(
        `SELECT shuffle_questions, shuffle_options, questions_per_student FROM assessments WHERE id = $1`,
        [assessmentId]
    );
    const { shuffle_questions, shuffle_options, questions_per_student } = shuffleResult.rows[0];

    const optionSeed = Math.floor(Math.random() * 2147483647);
    let orderedIds = [...questionIds];

    // Pool → subset: if questions_per_student is set, each student gets a
    // deterministic random subset. We shuffle first, then slice.
    // This ALWAYS uses seeded shuffle (even if shuffle_questions is false)
    // because the subset selection itself must be random per student.
    if (questions_per_student && questions_per_student < questionIds.length && userId) {
        orderedIds = seededShuffle(orderedIds, uuidToSeed(userId));
        orderedIds = orderedIds.slice(0, questions_per_student);
    } else if (shuffle_questions && userId) {
        orderedIds = seededShuffle(orderedIds, uuidToSeed(userId));
    }

    // Build option orders for MCQ questions if shuffle_options is enabled
    const optionOrders = {};
    if (shuffle_options) {
        for (const qId of questionIds) {
            const optResult = await pool.query(
                `SELECT id FROM question_mcq_options WHERE question_id = $1 ORDER BY display_order`,
                [qId]
            );
            if (optResult.rowCount > 0) {
                const optIds = optResult.rows.map(r => r.id);
                optionOrders[qId] = seededShuffle(optIds, optionSeed + uuidToSeed(qId));
            }
        }
    }

    const questionOrder = { questionIds: orderedIds, optionOrders };

    // Save to DB and mark as in_progress — identify row by email (canonical key)
    const updateKey = safeEmail || null;
    if (updateKey) {
        await pool.query(
            `UPDATE assessment_invitees
             SET question_order = $3, option_seed = $4, status = 'in_progress', started_at = now()
             WHERE assessment_id = $1 AND LOWER(email) = $2`,
            [assessmentId, updateKey, JSON.stringify(questionOrder), optionSeed]
        );
    } else {
        await pool.query(
            `UPDATE assessment_invitees
             SET question_order = $3, option_seed = $4, status = 'in_progress', started_at = now()
             WHERE assessment_id = $1 AND user_id = $2`,
            [assessmentId, userId, JSON.stringify(questionOrder), optionSeed]
        );
    }

    return questionOrder;
}

/**
 * Get all assessments available to a student:
 *   1. Assessments assigned to the student's class (via class_students + class_assessments)
 *   2. Open-to-all assessments (active/scheduled)
 *
 * Student's class is determined from class_students table using their user_id.
 * We NEVER accept class_id from frontend — always resolve from DB.
 */
async function getMyAssessments(pool, userId, filters = {}, userEmail = null) {
    const { status, page = 1, limit = 20 } = filters;
    const safeEmail = userEmail ? userEmail.toLowerCase().trim() : null;

    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    // Build effective_status CASE WHEN (same logic as getAssessments)
    const effectiveStatus = `
        CASE
            WHEN a.status IN ('active','scheduled') AND a.end_time IS NOT NULL AND a.end_time < now()
                THEN 'completed'
            WHEN a.status = 'scheduled'
                THEN 'active'
            ELSE a.status
        END
    `;

    // Status filter maps to the effective status, so 'active' includes both DB active + scheduled-not-yet-expired
    let statusFilterClause = "";
    if (status === "completed") {
        statusFilterClause = `AND a.status IN ('active','scheduled') AND a.end_time IS NOT NULL AND a.end_time < now()`;
    } else if (status === "active") {
        statusFilterClause = `AND a.status IN ('active','scheduled') AND (a.end_time IS NULL OR a.end_time >= now())`;
    } else if (status) {
        statusFilterClause = `AND a.status = '${status.replace(/'/g, "''")}'`;
    }

    // Visibility: student can see an assessment if:
    //   A. They have a row in assessment_invitees (individual invite)
    //   B. The assessment is assigned to an elective they're enrolled in
    //   C. The assessment is open to all
    const visibilityCondition = `
        (
            EXISTS (
                SELECT 1 FROM assessment_invitees ai2
                WHERE ai2.assessment_id = a.id AND LOWER(ai2.email) = LOWER($2)
            )
            OR EXISTS (
                SELECT 1
                FROM elective_assessments ea
                JOIN elective_students es ON es.elective_id = ea.elective_id
                WHERE ea.assessment_id = a.id
                  AND es.student_id = $1
            )
            OR a.is_open_to_all = true
        )
    `;

    const query = `
        SELECT DISTINCT ON (a.id)
            a.id, a.title, a.description,
            a.start_time, a.end_time, a.duration_minutes,
            a.is_open_to_all, a.shuffle_questions, a.shuffle_options,
            a.allow_back_and_forth,
            a.negative_marking_enabled, a.default_negative_type, a.default_negative_value,
            a.enable_screen_recording, a.enable_video_recording, a.enable_audio_recording,
            a.questions_per_student,
            s.display_name AS subject_name,
            (SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS question_count,
            (SELECT COALESCE(SUM(COALESCE(aq.marks, 1)), 0) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS total_marks,
            ai.status AS my_status,
            ai.started_at, ai.completed_at AS submitted_at,
            ar.total_score AS my_score,
            ar.max_score   AS my_max_score,
            CASE WHEN ar.max_score > 0
                 THEN ROUND((ar.total_score::numeric / ar.max_score::numeric * 100), 2)
                 ELSE NULL
            END AS my_percentage,
            (${effectiveStatus}) AS status,
            CASE
                WHEN a.status IN ('active','scheduled') AND a.end_time IS NOT NULL AND a.end_time < now() THEN 3
                WHEN a.status IN ('active','scheduled') THEN 1
                ELSE 2
            END AS _sort_priority
        FROM assessments a
        LEFT JOIN subjects s ON s.id = a.subject_id
        LEFT JOIN assessment_invitees ai ON ai.assessment_id = a.id
            AND LOWER(ai.email) = LOWER($2)
        LEFT JOIN assessment_results ar ON ar.assessment_id = a.id AND ar.student_id = $1
        WHERE a.is_active = true
          AND a.status IN ('active', 'scheduled')
          AND ${visibilityCondition}
          ${statusFilterClause}
        ORDER BY a.id, _sort_priority
    `;

    // Wrap in outer sort because DISTINCT ON requires consistent ORDER BY
    const wrappedQuery = `
        SELECT * FROM (${query}) sub
        ORDER BY _sort_priority, start_time ASC NULLS LAST
        LIMIT $3 OFFSET $4
    `;


    const result = await pool.query(wrappedQuery, [userId, safeEmail, safeLimit, offset]);

    const countQuery = `
        SELECT COUNT(DISTINCT a.id)
        FROM assessments a
        LEFT JOIN assessment_invitees ai ON ai.assessment_id = a.id
            AND LOWER(ai.email) = LOWER($2)
        WHERE a.is_active = true
          AND a.status IN ('active', 'scheduled')
          AND ${visibilityCondition}
          ${statusFilterClause}
    `;
    const countResult = await pool.query(countQuery, [userId, safeEmail]);

    return {
        assessments: result.rows.map((a) => ({
            id: a.id,
            title: a.title,
            description: a.description,
            subject_name: a.subject_name,          // snake_case to match frontend normalizeAssessment
            status: a.status,                       // effective status (active/completed/archived)
            start_time: a.start_time,
            end_time: a.end_time,
            duration_minutes: a.duration_minutes,
            // If questions_per_student is set, show that number to the student
            // so the UI correctly reflects how many questions they will get.
            questions_per_student: a.questions_per_student || null,
            question_count: a.questions_per_student
                ? Math.min(parseInt(a.question_count), a.questions_per_student)
                : parseInt(a.question_count),
            total_questions: a.questions_per_student
                ? Math.min(parseInt(a.question_count), a.questions_per_student)
                : parseInt(a.question_count),  // alias for frontend compatibility
            // Compute total_marks proportionally if questions_per_student is set
            // (assumes uniform marks per question for the estimate).
            // If avg_per_q is non-zero, scale: total_marks * (qps / total_q)
            total_marks: (() => {
                const pool = parseInt(a.question_count);
                const marks = parseInt(a.total_marks) || 0;
                const qps = a.questions_per_student;
                if (qps && pool > 0) {
                    return Math.round((marks / pool) * Math.min(qps, pool) * 100) / 100;
                }
                return marks;
            })(),
            is_open_to_all: a.is_open_to_all,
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
            // Invitee status
            invitee_status: a.my_status || "invited",   // frontend reads attempt_status → invitee_status
            started_at: a.started_at || null,
            submitted_at: a.submitted_at || null,
            // Score (null = not graded yet / MCQ grading pending)
            my_score:      a.my_score      != null ? parseFloat(a.my_score)      : null,
            my_max_score:  a.my_max_score  != null ? parseFloat(a.my_max_score)  : null,
            my_percentage: a.my_percentage != null ? parseFloat(a.my_percentage) : null,
        })),
        pagination: {
            page: safePage,
            limit: safeLimit,
            total: parseInt(countResult.rows[0].count),
        },
    };
}


/**
 * Get assessment questions for a student who has started the assessment.
 * Serves questions in their shuffled order. STRIPS correct answers and solutions.
 */
async function getAssessmentForStudent(pool, assessmentId, userId, options = {}) {
    const { submissionsTable = 'submissions', userEmail = null } = options;
    const safeEmail = userEmail ? userEmail.toLowerCase().trim() : null;

    // 1. Verify the student has started (has a question_order) — lookup by user_id first
    let invResult = await pool.query(
        `SELECT question_order, option_seed, status
         FROM assessment_invitees
         WHERE assessment_id = $1 AND user_id = $2`,
        [assessmentId, userId]
    );

    // Fallback: email-invited students may still have user_id IS NULL if /start
    // hasn't upgraded their row yet. Match by email and upgrade on the fly.
    if (invResult.rowCount === 0 && safeEmail) {
        const emailResult = await pool.query(
            `SELECT question_order, option_seed, status
             FROM assessment_invitees
             WHERE assessment_id = $1 AND user_id IS NULL AND LOWER(email) = LOWER($2)`,
            [assessmentId, safeEmail]
        );
        if (emailResult.rowCount > 0) {
            // Upgrade the email-only invite row with the real user_id so future
            // lookups (answer saves, heartbeats, submission) work by user_id.
            await pool.query(
                `UPDATE assessment_invitees
                 SET user_id = $1
                 WHERE assessment_id = $2 AND user_id IS NULL AND LOWER(email) = LOWER($3)`,
                [userId, assessmentId, safeEmail]
            );
            invResult = emailResult;
        }
    }

    if (invResult.rowCount === 0) {
        throw { status: 403, message: "You are not invited to this assessment" };
    }

    const invitee = invResult.rows[0];
    if (!invitee.question_order) {
        throw { status: 403, message: "You have not started this assessment. Call /start first." };
    }

    if (invitee.status === "submitted") {
        throw { status: 400, message: "You have already submitted this assessment." };
    }

    // 2. Get assessment metadata
    const aResult = await pool.query(
        `SELECT a.*, s.display_name AS subject_name
         FROM assessments a
         LEFT JOIN subjects s ON s.id = a.subject_id
         WHERE a.id = $1`,
        [assessmentId]
    );

    if (aResult.rowCount === 0) {
        throw { status: 404, message: "Assessment not found" };
    }

    const assessment = aResult.rows[0];
    const questionOrder = invitee.question_order;

    // 3. Fetch sections
    const secResult = await pool.query(
        `SELECT * FROM assessment_sections WHERE assessment_id = $1 ORDER BY display_order`,
        [assessmentId]
    );

    // 4. Fetch all questions for this assessment
    const qResult = await pool.query(
        `SELECT aq.question_id, aq.marks, aq.display_order,
                aq.negative_marking_enabled, aq.negative_marking_type, aq.negative_value,
                aq.partial_marking, aq.section_id,
                q.type, q.title, q.description, q.difficulty, q.tags, q.topic,
                q.default_marks
         FROM assessment_questions aq
         JOIN questions q ON q.id = aq.question_id
         WHERE aq.assessment_id = $1`,
        [assessmentId]
    );

    // Build a map for quick lookup
    const questionMap = {};
    for (const q of qResult.rows) {
        questionMap[q.question_id] = q;
    }

    // 5. Build questions in the student's shuffled order
    const orderedQuestions = [];
    for (let i = 0; i < questionOrder.questionIds.length; i++) {
        const qId = questionOrder.questionIds[i];
        const q = questionMap[qId];
        if (!q) continue;

        const studentQuestion = {
            questionId: q.question_id,
            questionNumber: i + 1,
            type: q.type,
            title: q.title,
            description: q.description,
            difficulty: q.difficulty,
            tags: q.tags,
            topic: q.topic,
            marks: q.marks || q.default_marks,
            negativeMarkingEnabled: q.negative_marking_enabled,
            negativeMarkingType: q.negative_marking_type,
            negativeValue: q.negative_value,
            partialMarking: q.partial_marking,
            sectionId: q.section_id,
        };

        // Enrich with type-specific data (no correct answers!)
        if (q.type === "mcq") {
            const optResult = await pool.query(
                `SELECT id, option_text, display_order
                 FROM question_mcq_options
                 WHERE question_id = $1
                 ORDER BY display_order`,
                [qId]
            );

            let options = optResult.rows;

            // Apply shuffled option order if available
            if (questionOrder.optionOrders && questionOrder.optionOrders[qId]) {
                const shuffledIds = questionOrder.optionOrders[qId];
                const optMap = {};
                options.forEach((o) => { optMap[o.id] = o; });
                options = shuffledIds
                    .map((optId) => optMap[optId])
                    .filter(Boolean);
            }

            // STRIP is_correct — student must NOT see which is correct
            studentQuestion.options = options.map((o, idx) => ({
                id: o.id,
                text: o.option_text,
                displayOrder: idx,
            }));

            const detailResult = await pool.query(
                `SELECT allow_multiple_correct FROM question_mcq_details WHERE question_id = $1`,
                [qId]
            );
            studentQuestion.allowMultipleCorrect =
                detailResult.rows[0]?.allow_multiple_correct || false;
        }

        if (["coding", "output_based", "debugging", "sql_query"].includes(q.type)) {
            const codeResult = await pool.query(
                `SELECT language_templates, hints FROM question_code_details WHERE question_id = $1`,
                [qId]
            );
            if (codeResult.rows[0]) {
                // Strip runner code from each language — students only get the stub (body)
                const rawTemplates = codeResult.rows[0].language_templates || {};
                const safeTemplates = {};
                for (const [lang, tpl] of Object.entries(rawTemplates)) {
                    safeTemplates[lang] = { header: tpl.header || "", body: tpl.body || "", footer: tpl.footer || "" };
                }
                studentQuestion.languageTemplates = safeTemplates;
                studentQuestion.supportedLanguages = Object.keys(safeTemplates);
                studentQuestion.hints = codeResult.rows[0].hints;
                // STRIP: expected_output, test_cases (hidden), solution_code_per_lang, runner
            }
        }

        if (["short_descriptive", "long_descriptive"].includes(q.type)) {
            const descResult = await pool.query(
                `SELECT word_limit FROM question_descriptive_details WHERE question_id = $1`,
                [qId]
            );
            if (descResult.rows[0]) {
                studentQuestion.wordLimit = descResult.rows[0].word_limit;
                // STRIP: expected_answer, rubric
            }
        }

        orderedQuestions.push(studentQuestion);
    }

    // 6. Fetch student's existing submissions (for resume)
    let submittedAnswers = {};
    try {
        const subResult = await pool.query(
            `SELECT question_id, answer, submitted_at
             FROM ${submissionsTable}
             WHERE assessment_id = $1 AND student_id = $2
             ORDER BY submitted_at DESC`,
            [assessmentId, userId]
        );

        // Build a map of latest answer per question
        for (const sub of subResult.rows) {
            if (!submittedAnswers[sub.question_id]) {
                submittedAnswers[sub.question_id] = sub.answer;
            }
        }
    } catch (e) {
        // Table may not exist yet or have different schema — return empty answers
        submittedAnswers = {};
    }

    return {
        assessment: {
            id: assessment.id,
            title: assessment.title,
            description: assessment.description,
            subjectName: assessment.subject_name,
            durationMinutes: assessment.duration_minutes,
            startTime: assessment.start_time,
            endTime: assessment.end_time,
            allowBackAndForth: assessment.allow_back_and_forth,
            enableScreenRecording: assessment.enable_screen_recording,
            enableVideoRecording: assessment.enable_video_recording,
            enableAudioRecording: assessment.enable_audio_recording,
        },
        sections: secResult.rows,
        questions: orderedQuestions,
        totalQuestions: orderedQuestions.length,
        savedAnswers: submittedAnswers,
    };
}

// ══════════════════════════════════════════════
//  ASSESSMENT RESULTS (admin view — all invitees with scores)
// ══════════════════════════════════════════════

/**
 * Get full results for all invitees of an assessment.
 *
 * Returns per-student:
 *   - invite + participation status and timestamps
 *   - total_score, max_score, percentage, rank (from assessment_results)
 *   - questions attempted, correct, incorrect counts (from submissions)
 *   - proctoring warning count
 *   - student profile (usn, branch, semester, section) if available
 *
 * Query params: status, search, page, limit, sort_by, sort_dir
 */
async function getAssessmentResults(pool, globalPool, assessmentId, filters = {}) {
    const {
        status,
        search,
        page = 1,
        limit = 50,
        sort_by = 'rank',
        sort_dir = 'ASC',
    } = filters;

    const safeLimit  = Math.min(Math.max(parseInt(limit)  || 50, 1), 200);
    const safePage   = Math.max(parseInt(page)  || 1, 1);
    const offset     = (safePage - 1) * safeLimit;

    const ALLOWED_SORTS = {
        rank:        'ar.rank',
        score:       'ar.total_score',
        percentage:  'ar.percentage',
        name:        'ai.full_name',
        status:      'ai.status',
        started_at:  'ai.started_at',
        submitted_at:'ai.submitted_at',
    };
    const orderCol = ALLOWED_SORTS[sort_by] || 'ar.rank';
    const orderDir = sort_dir.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    const conditions = [`ai.assessment_id = $1`];
    const params = [assessmentId];
    let idx = 2;

    if (status) {
        conditions.push(`ai.status = $${idx++}`);
        params.push(status);
    }

    if (search) {
        conditions.push(`(ai.full_name ILIKE $${idx} OR ai.email ILIKE $${idx})`);
        params.push(`%${search}%`);
        idx++;
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    // Total count
    const countResult = await pool.query(
        `SELECT COUNT(*) FROM assessment_invitees ai ${where}`,
        params
    );


    // Main query — joins invitees → results → student profile (org-scoped)
    const result = await pool.query(
        `SELECT
            -- ── Invitee core ──────────────────────────────
            ai.user_id,
            ai.email,
            ai.full_name,
            ai.status                          AS participation_status,
            ai.invited_at,
            ai.started_at,
            ai.completed_at,
            ai.submitted_at,

            -- ── Assessment result (aggregated scores) ─────
            ar.total_score,
            ar.max_score,
            ar.percentage,
            ar.rank,
            CASE
                WHEN ai.started_at IS NOT NULL AND ai.submitted_at IS NOT NULL
                THEN EXTRACT(EPOCH FROM (ai.submitted_at - ai.started_at))::INT
                ELSE NULL
            END AS time_taken_seconds,


            -- ── Per-question breakdown (from submissions) ─
            COALESCE(sub_stats.answered,     0) AS questions_answered,
            COALESCE(sub_stats.correct,      0) AS questions_correct,
            COALESCE(sub_stats.incorrect,    0) AS questions_incorrect,
            COALESCE(sub_stats.auto_graded,  0) AS questions_auto_graded,

            -- ── Proctoring ────────────────────────────────
            COALESCE(pw_stats.warning_count, 0) AS proctoring_warning_count,

            -- ── Student profile (college track) ───────────
            sp.usn,
            sp.branch,
            sp.semester,
            sp.section


         FROM assessment_invitees ai

         -- results (LEFT — not every invitee will have results yet)
         LEFT JOIN assessment_results ar
                ON ar.assessment_id = ai.assessment_id
               AND ar.student_id    = ai.user_id

         -- submission stats (aggregate per student per assessment)
         LEFT JOIN (
             SELECT
                 assessment_id,
                 student_id,
                 COUNT(*)                                          AS answered,
                 COUNT(*) FILTER (WHERE score > 0)                AS correct,
                 COUNT(*) FILTER (WHERE score IS NOT NULL AND score <= 0) AS incorrect,
                 COUNT(*) FILTER (WHERE auto_graded = true)       AS auto_graded
             FROM submissions
             GROUP BY assessment_id, student_id
         ) sub_stats
                ON sub_stats.assessment_id = ai.assessment_id
               AND sub_stats.student_id    = ai.user_id

         -- proctoring warning count
         LEFT JOIN (
             SELECT
                 assessment_id,
                 student_id,
                 COUNT(*) AS warning_count
             FROM proctoring_warnings
             GROUP BY assessment_id, student_id
         ) pw_stats
                ON pw_stats.assessment_id = ai.assessment_id
               AND pw_stats.student_id    = ai.user_id

         -- org student profile (soft join — may not exist for company-track users)
         LEFT JOIN org_student_profiles sp ON sp.user_id = ai.user_id

         ${where}

         ORDER BY
             -- NULLs last for rank / score when students haven't submitted
             ${orderCol} ${orderDir} NULLS LAST,
             ai.invited_at ASC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, safeLimit, offset]
    );

    // ── Global-DB user lookup (name + email fallback) ──────────
    // assessment_invitees stores full_name/email for invited-by-email students,
    // but class-based students have null there — look them up in the global users table.
    const userIds = result.rows
        .map(r => r.user_id)
        .filter(Boolean);

    const userMap = {};
    if (userIds.length > 0 && globalPool) {
        const placeholders = userIds.map((_, i) => `$${i + 1}`).join(', ');
        const userResult = await globalPool.query(
            `SELECT id, name, email FROM users WHERE id = ANY(ARRAY[${placeholders}]::uuid[])`,
            userIds
        );
        for (const u of userResult.rows) {
            userMap[u.id] = { name: u.name, email: u.email };
        }
    }

    // Fetch assessment meta (title, max possible score) once
    const metaResult = await pool.query(
        `SELECT a.title, a.description, a.duration_minutes, a.start_time, a.end_time, a.status,
                a.questions_per_student,
                s.display_name AS subject_name,
                (SELECT COALESCE(SUM(COALESCE(aq.marks, q.default_marks)), 0)
                 FROM assessment_questions aq
                 JOIN questions q ON q.id = aq.question_id
                 WHERE aq.assessment_id = a.id)  AS total_possible_score,
                (SELECT COUNT(*) FROM assessment_questions WHERE assessment_id = a.id) AS total_questions_pool,
                (SELECT COUNT(*) FROM assessment_invitees WHERE assessment_id = a.id) AS total_invited,
                (SELECT COUNT(*) FROM assessment_invitees WHERE assessment_id = a.id AND status = 'submitted') AS total_submitted
         FROM assessments a
         LEFT JOIN subjects s ON s.id = a.subject_id
         WHERE a.id = $1`,
        [assessmentId]
    );

    if (metaResult.rowCount === 0) {
        throw { status: 404, message: 'Assessment not found' };
    }

    const meta = metaResult.rows[0];
    // If questions_per_student is set, show the per-student count and scaled marks as the "effective" totals.
    const poolSize = parseInt(meta.total_questions_pool) || 0;
    const qps = meta.questions_per_student ? parseInt(meta.questions_per_student) : null;
    const effectiveQCount = qps ? Math.min(qps, poolSize) : poolSize;
    const poolScore = parseFloat(meta.total_possible_score) || 0;
    const effectiveMaxScore = (qps && poolSize > 0)
        ? Math.round((poolScore / poolSize) * effectiveQCount * 100) / 100
        : poolScore;

    return {
        assessment: {
            ...meta,
            total_questions: effectiveQCount,      // per-student count (or full pool if no QPS)
            total_questions_pool: poolSize,         // raw pool size (for admin info)
            total_possible_score: effectiveMaxScore, // per-student max
        },
        results: result.rows.map(r => {
            const globalUser = userMap[r.user_id] || {};
            return {
            // Identity
            userId:                r.user_id,
            email:                 r.email  || globalUser.email  || null,
            fullName:              r.full_name || globalUser.name || null,

            // Participation
            participationStatus:   r.participation_status,  // invited | in_progress | submitted | disqualified
            invitedAt:             r.invited_at,
            startedAt:             r.started_at,
            completedAt:           r.completed_at,
            submittedAt:           r.submitted_at,

            // Scores
            totalScore:            r.total_score !== null ? parseFloat(r.total_score) : null,
            maxScore:              r.max_score   !== null ? parseFloat(r.max_score)   : null,
            percentage:            r.percentage  !== null ? parseFloat(r.percentage)  : null,
            rank:                  r.rank,
            timeTakenSeconds:      r.time_taken_seconds,

            // Submission breakdown
            questionsAnswered:     parseInt(r.questions_answered),
            questionsCorrect:      parseInt(r.questions_correct),
            questionsIncorrect:    parseInt(r.questions_incorrect),
            questionsAutoGraded:   parseInt(r.questions_auto_graded),

            // Proctoring
            proctoringWarnings:    parseInt(r.proctoring_warning_count),

            // Student profile (null if company/external track)
            studentProfile: (r.usn || r.branch || r.semester || r.section) ? {
                usn:            r.usn || null,
                branch:         r.branch || null,
                semester:       r.semester || null,
                section:        r.section || null,
            } : null,

        }; }),
        pagination: {
            page:   safePage,
            limit:  safeLimit,
            total:  parseInt(countResult.rows[0].count),
        },
    };
}

/**
 * Get detailed per-question answers for a single student in an assessment.
 * Used by admin to see what each student answered.
 *
 * Returns:
 *   - student identity + result summary (score, rank, timestamps)
 *   - per-question: question text, student's answer, correct answer, score
 */
async function getStudentResult(pool, globalPool, assessmentId, studentId) {
    // ── 1. Summary row from assessment_results + invitee ──────────────────
    const summaryResult = await pool.query(
        `SELECT
             ai.user_id,
             ai.email,
             ai.full_name,
             ai.status             AS participation_status,
             ai.started_at,
             ai.submitted_at,
             ar.total_score,
             ar.max_score,
             ar.percentage,
             ar.rank,
             CASE
                 WHEN ai.started_at IS NOT NULL AND ai.submitted_at IS NOT NULL
                 THEN EXTRACT(EPOCH FROM (ai.submitted_at - ai.started_at))::INT
                 ELSE NULL
             END AS time_taken_seconds,
             sp.usn, sp.branch, sp.semester, sp.section
         FROM assessment_invitees ai
         LEFT JOIN assessment_results ar
                ON ar.assessment_id = ai.assessment_id AND ar.student_id = ai.user_id
         LEFT JOIN org_student_profiles sp ON sp.user_id = ai.user_id
         WHERE ai.assessment_id = $1 AND ai.user_id = $2`,
        [assessmentId, studentId]
    );

    if (summaryResult.rowCount === 0) {
        throw { status: 404, message: 'Student result not found' };
    }
    const summary = summaryResult.rows[0];

    // Global name/email fallback
    let globalName = null, globalEmail = null;
    if (globalPool) {
        const uRes = await globalPool.query(
            `SELECT name, email FROM users WHERE id = $1::uuid`,
            [studentId]
        );
        if (uRes.rowCount > 0) {
            globalName  = uRes.rows[0].name;
            globalEmail = uRes.rows[0].email;
        }
    }

    // ── 2. Per-question answers joined with question data ──────────────────
    const answersResult = await pool.query(
        `SELECT
             s.question_id,
             s.answer,
             s.score,
             s.max_score,
             s.auto_graded,
             s.submitted_at       AS answered_at,
             q.title              AS question_title,
             q.description        AS question_description,
             q.type               AS question_type,
             aq.display_order,
             aq.marks             AS assigned_marks
         FROM submissions s
         JOIN questions q           ON q.id = s.question_id
         JOIN assessment_questions aq
              ON aq.assessment_id = s.assessment_id AND aq.question_id = s.question_id
         WHERE s.assessment_id = $1 AND s.student_id = $2
         ORDER BY aq.display_order ASC`,
        [assessmentId, studentId]
    );

    // Enrich MCQ answers: resolve selected option texts + correct options
    const questions = [];
    for (const row of answersResult.rows) {
        const q = {
            questionId:    row.question_id,
            displayOrder:  row.display_order,
            title:         row.question_title,
            description:   row.question_description,
            type:          row.question_type,
            marks:         parseFloat(row.assigned_marks || row.max_score) || 0,
            score:         row.score !== null ? parseFloat(row.score) : null,
            answeredAt:    row.answered_at,
            rawAnswer:     row.answer,
            selectedOptions: [],
            correctOptions:  [],
            allOptions:      [],
        };

        if (row.question_type === 'mcq') {
            // Fetch all options for this question
            const optResult = await pool.query(
                `SELECT id, option_text, is_correct, display_order
                 FROM question_mcq_options
                 WHERE question_id = $1
                 ORDER BY display_order`,
                [row.question_id]
            );
            q.allOptions = optResult.rows;
            q.correctOptions = optResult.rows.filter(o => o.is_correct).map(o => o.id);

            // Parse selected option IDs from answer JSON
            let selectedIds = [];
            try {
                const parsed = typeof row.answer === 'string' ? JSON.parse(row.answer) : row.answer;
                selectedIds = Array.isArray(parsed) ? parsed : [];
            } catch (_) { /* leave empty */ }
            q.selectedOptions = selectedIds;
        }

        questions.push(q);
    }

    return {
        student: {
            userId:             summary.user_id,
            email:              summary.email || globalEmail,
            fullName:           summary.full_name || globalName,
            participationStatus: summary.participation_status,
            startedAt:          summary.started_at,
            submittedAt:        summary.submitted_at,
            timeTakenSeconds:   summary.time_taken_seconds,
            totalScore:         summary.total_score !== null ? parseFloat(summary.total_score) : null,
            maxScore:           summary.max_score   !== null ? parseFloat(summary.max_score)   : null,
            percentage:         summary.percentage  !== null ? parseFloat(summary.percentage)  : null,
            rank:               summary.rank,
            profile: (summary.usn || summary.branch) ? {
                usn:      summary.usn,
                branch:   summary.branch,
                semester: summary.semester,
                section:  summary.section,
            } : null,
        },
        questions,
    };
}

module.exports = {
    createAssessment,
    getAssessments,
    getAssessmentById,
    updateAssessment,
    publishAssessment,
    archiveAssessment,
    restoreAssessment,
    addInvitees,
    removeInvitee,
    updateInvitee,
    getInvitees,
    addSection,
    updateSection,
    deleteSection,
    getSections,
    addQuestions,
    removeQuestion,
    updateAssessmentQuestion,
    getAssessmentQuestions,
    getOrCreateStudentQuestionOrder,
    getMyAssessments,
    getAssessmentForStudent,
    getAssessmentResults,
    getStudentResult,
};


