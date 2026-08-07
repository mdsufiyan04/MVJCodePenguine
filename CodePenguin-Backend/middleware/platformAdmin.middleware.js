/**
 * platformAdmin.middleware.js
 *
 * Protects platform admin routes.
 * Checks req.user.isPlatformAdmin === true (from JWT).
 *
 * MUST run after authMiddleware.
 *
 * Usage:
 *   router.get('/route', authMiddleware, platformAdminMiddleware, handler)
 */

function platformAdminMiddleware(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    if (!req.user.isPlatformAdmin) {
        return res.status(403).json({
            message: "Forbidden — Platform admin access required",
        });
    }

    next();
}

module.exports = platformAdminMiddleware;
