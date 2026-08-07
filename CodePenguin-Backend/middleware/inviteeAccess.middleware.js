/**
 * inviteeAccess.middleware.js — Tier 2 (Soft) org-access gate
 *
 * Used exclusively on student-facing assessment routes:
 *   GET  /my, POST /:id/start, GET /:id/take, POST /:id/answer,
 *   GET  /:id/answers, POST /:id/heartbeat, GET /:id/heartbeat,
 *   POST /:id/autosave-code, GET /:id/saved-code/:qId,
 *   POST /:id/warning, POST /:id/run-code, POST /:id/submit-code,
 *   POST /:id/submit
 *
 * Access logic (in order):
 *   1. Formal org member → use their real role (admin/faculty/student etc.)
 *   2. Not a member, but has an email invite in this org → role = 'student'
 *   3. Not a member, but org has open-to-all assessments → role = 'student'
 *   4. None of the above → 403
 *
 * Security:
 *   - req.orgPool is ALWAYS this subdomain's org DB (set by contextMiddleware).
 *     Cross-org data access is structurally impossible regardless of JWT orgId.
 *   - Fine-grained per-assessment access is enforced by service functions
 *     (assessment_invitees email check per assessment_id).
 *
 * MUST run after: contextMiddleware → authMiddleware
 */

const globalPool = require("../config/db");

async function inviteeAccessMiddleware(req, res, next) {
    // Org context must exist (set by context.middleware.js)
    if (!req.orgPool || !req.orgId) {
        return res.status(400).json({
            message: "No organization context. Access this route via an org subdomain.",
        });
    }

    // User must be authenticated (set by auth.middleware.js)
    if (!req.user) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    try {
        // ── FAST PATH: JWT already encodes org context for THIS org ─────────
        // When a student logs into the org subdomain, the JWT is issued with
        // { orgId, role } pre-filled. Under high load (100+ concurrent VUs),
        // querying globalPool for every request exhausts the connection pool → 500.
        // Short-circuit: trust the JWT role when orgId matches this org.
        // Security: JWT is signed + expiry-enforced; revocation is the edge case.
        if (req.user.orgId === req.orgId && req.user.role) {
            req.role           = req.user.role;
            req.deptId         = null;
            req.isSubstituteAdmin = false;
            req.effectiveRole  = req.user.role;
            return next();
        }

        // ── 1. Check formal org membership (fastest path) ────────────────
        const memberResult = await globalPool.query(
            `SELECT role, is_active, department, is_substitute_admin
             FROM organization_members
             WHERE user_id = $1 AND organization_id = $2`,
            [req.user.uid, req.orgId]
        );

        if (memberResult.rowCount > 0) {
            const m = memberResult.rows[0];

            if (!m.is_active) {
                return res.status(403).json({
                    message: "Your membership in this organization is inactive",
                });
            }

            // Formal member — set full role context (same as orgRoleMiddleware)
            req.role = m.role;
            req.deptId = m.department || null;
            req.isSubstituteAdmin = m.is_substitute_admin === true;
            req.effectiveRole = (req.isSubstituteAdmin && req.role === "faculty")
                ? "admin"
                : req.role;

            return next();
        }

        // ── 2. Not a formal member — check for email invite in this org ──
        // req.orgPool is scoped to this org's DB — no cross-org leakage possible.
        // This allows email-invited students who haven't been formally enrolled yet.
        const userEmail = req.user.email;
        if (userEmail) {
            const inviteResult = await req.orgPool.query(
                `SELECT 1 FROM assessment_invitees ai
                 JOIN assessments a ON a.id = ai.assessment_id
                 WHERE LOWER(ai.email) = LOWER($1)
                   AND a.is_active = true
                 LIMIT 1`,
                [userEmail]
            );

            if (inviteResult.rowCount > 0) {
                // Email-invited student — grant student-level access
                req.role = "student";
                req.deptId = null;
                req.isSubstituteAdmin = false;
                req.effectiveRole = "student";
                return next();
            }
        }

        // ── 3. Check for any open-to-all assessments in this org ─────────
        // If the org has open assessments, any authenticated user can attempt them.
        // Actual access per-assessment is still gated by the service layer.
        const openResult = await req.orgPool.query(
            `SELECT 1 FROM assessments
             WHERE is_open_to_all = true AND is_active = true
             LIMIT 1`
        );

        if (openResult.rowCount > 0) {
            req.role = "student";
            req.deptId = null;
            req.isSubstituteAdmin = false;
            req.effectiveRole = "student";
            return next();
        }

        // ── 4. No access path found ───────────────────────────────────────
        return res.status(403).json({
            message: "You are not invited to any assessment in this organization",
        });

    } catch (err) {
        console.error("inviteeAccess middleware error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = inviteeAccessMiddleware;
