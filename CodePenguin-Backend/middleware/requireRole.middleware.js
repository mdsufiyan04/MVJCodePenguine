/**
 * requireRole.middleware.js
 *
 * Factory middleware for role-based access control within an org.
 * MUST run after: contextMiddleware → authMiddleware → orgRoleMiddleware
 *
 * Usage:
 *   const requireRole = require('./requireRole.middleware');
 *
 *   // Single role
 *   router.post('/questions', authMiddleware, orgRoleMiddleware, requireRole('admin'), handler);
 *
 *   // Multiple roles (any of these pass)
 *   router.get('/members', authMiddleware, orgRoleMiddleware, requireRole('admin', 'super_admin'), handler);
 *
 * Role hierarchy (highest → lowest):
 *   super_admin > admin > student / candidate
 *
 * Delete protection:
 *   Admins and super_admins cannot delete data (soft delete only).
 *   Only platform admins can hard delete via the platform admin portal.
 */

// Role hierarchy for >= checks
const ROLE_HIERARCHY = {
    super_admin: 4,
    admin: 3,
    faculty: 2.5,
    student: 2,
    candidate: 2,
};

/**
 * Returns middleware that allows only the specified roles.
 * @param {...string} allowedRoles - e.g. requireRole('admin', 'super_admin')
 */
function requireRole(...allowedRoles) {
    return function (req, res, next) {
        if (!req.role) {
            return res.status(403).json({
                message: "Role not resolved. Ensure orgRoleMiddleware runs first.",
            });
        }

        if (!allowedRoles.includes(req.role)) {
            return res.status(403).json({
                message: `Forbidden — requires role: ${allowedRoles.join(" or ")}. Your role: ${req.role}`,
            });
        }

        next();
    };
}

/**
 * Blocks DELETE HTTP method for admin and super_admin roles.
 * Soft delete (PATCH with is_active=false) is the only allowed deletion.
 *
 * Usage: apply BEFORE route handlers on any route that could receive DELETE
 *   router.use(noDeleteMiddleware);
 */
function noDeleteMiddleware(req, res, next) {
    if (req.method === "DELETE") {
        const protectedRoles = ["admin", "super_admin"];
        if (req.role && protectedRoles.includes(req.role)) {
            return res.status(403).json({
                message: "Delete operations are not permitted. Use soft delete (set is_active = false).",
            });
        }
    }
    next();
}

module.exports = { requireRole, noDeleteMiddleware };
