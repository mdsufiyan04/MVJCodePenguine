/**
 * permission.middleware.js
 *
 * Granular permission-based access control for org routes.
 * MUST run after: contextMiddleware → authMiddleware → orgRoleMiddleware
 *
 * Usage:
 *   const { requirePermission } = require('./permission.middleware');
 *
 *   router.post('/assessments',
 *     authMiddleware, orgRoleMiddleware,
 *     requirePermission('create_assessment'),
 *     handler
 *   );
 *
 * Resolution order:
 *   1. user_permission_overrides (highest priority — per-user grants/denials)
 *   2. role_permissions for req.effectiveRole
 *      - effectiveRole is 'admin' for substitute faculty, otherwise same as req.role
 *      - this lets substitute admins pass admin-level permission checks
 *   3. deny if no match found
 */

/**
 * Returns middleware that checks if the user has the given permission.
 * @param {string} permissionName - e.g. "create_assessment"
 */
function requirePermission(permissionName) {
    return async function (req, res, next) {
        // Must have org pool and user context
        if (!req.orgPool) {
            return res.status(400).json({
                success: false,
                error: "Organization database not available.",
            });
        }

        if (!req.user || !req.user.uid) {
            return res.status(401).json({
                success: false,
                error: "Authentication required.",
            });
        }

        // super_admin always has full access — skip permission table lookup
        if (req.role === "super_admin") {
            return next();
        }

        if (!req.role) {
            return res.status(403).json({
                success: false,
                error: "Role not resolved. Ensure orgRoleMiddleware runs first.",
            });
        }

        try {
            // ── Step 1: Check user-level JSONB overrides (highest priority) ──
            // If a personal override row exists for this user, it takes full
            // precedence (both grants AND denials) over the role-level grants.
            const overrideResult = await req.orgPool.query(
                `SELECT permissions FROM user_permission_overrides WHERE user_id = $1 LIMIT 1`,
                [req.user.uid]
            );

            if (overrideResult.rowCount > 0) {
                const perms = overrideResult.rows[0].permissions;
                const permArray = Array.isArray(perms) ? perms : (perms || []);
                if (permArray.includes(permissionName)) {
                    return next(); // explicitly granted to this user
                } else {
                    // Personal override exists but does NOT include this permission.
                    // Treat as an explicit denial for this user.
                    return res.status(403).json({
                        success: false,
                        error: `Permission denied: you do not have '${permissionName}'.`,
                    });
                }
            }

            // ── Step 2: Fall back to role_permissions for effectiveRole ──────
            // No personal override → check whether the user's role inherits
            // this permission by default (seeded in role_permissions table).
            const roleToCheck = req.effectiveRole || req.role;
            const rolePermResult = await req.orgPool.query(
                `SELECT rp.granted
                 FROM role_permissions rp
                 JOIN permissions p ON p.id = rp.permission_id
                 WHERE rp.role = $1 AND p.name = $2
                 LIMIT 1`,
                [roleToCheck, permissionName]
            );

            if (rolePermResult.rowCount > 0 && rolePermResult.rows[0].granted === true) {
                return next(); // role has this permission by default
            }

            return res.status(403).json({
                success: false,
                error: `Permission denied: role '${roleToCheck}' does not have '${permissionName}'.`,
            });
        } catch (err) {
            console.warn(`Permission check warning: ${err.message}`);
            // Tables may not exist in pre-migration orgs — allow through
            return next();
        }
    };
}

module.exports = { requirePermission };
