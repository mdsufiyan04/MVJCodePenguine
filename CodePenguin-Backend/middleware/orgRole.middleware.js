/**
 * orgRole.middleware.js — Layer 3
 *
 * Resolves the authenticated user's role within the current org.
 * MUST run after: contextMiddleware → authMiddleware
 *
 * Queries organization_members in the GLOBAL DB.
 * Attaches to request:
 *   req.role             — raw role from DB ('super_admin', 'admin', 'faculty', 'student', 'candidate')
 *   req.deptId           — dept_id from DB (null for super_admin)
 *   req.isSubstituteAdmin — boolean, true only for faculty with is_substitute_admin = true
 *   req.effectiveRole    — permission-check role: 'admin' for substitute faculty, otherwise same as req.role
 *
 * Never trusts the JWT for role — always resolved fresh from DB.
 */

const globalPool = require("../config/db");

async function orgRoleMiddleware(req, res, next) {
    // Org context must exist (set by context.middleware.js)
    const orgId = req.orgId;

    if (!orgId) {
        return res.status(400).json({
            message: "No organization context. Access this route via an org subdomain.",
        });
    }

    // User must be authenticated (set by auth.middleware.js)
    if (!req.user) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    try {
        const result = await globalPool.query(
            `SELECT role, is_active, department, is_substitute_admin
             FROM organization_members
             WHERE user_id = $1 AND organization_id = $2`,
            [req.user.uid, orgId]
        );

        if (result.rowCount === 0) {
            return res.status(403).json({
                message: "You are not a member of this organization",
            });
        }

        const membership = result.rows[0];

        if (!membership.is_active) {
            return res.status(403).json({
                message: "Your membership in this organization is inactive",
            });
        }

        req.role = membership.role;
        req.deptId = membership.department || null;
        req.isSubstituteAdmin = membership.is_substitute_admin === true;

        req.effectiveRole = (req.isSubstituteAdmin && req.role === "faculty")
            ? "admin"
            : req.role;

        next();
    } catch (err) {
        console.error("OrgRole middleware error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = orgRoleMiddleware;
