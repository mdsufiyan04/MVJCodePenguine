const jwt = require("jsonwebtoken");

/**
 * auth.middleware.js — Layer 2
 *
 * Verifies JWT and attaches decoded payload to req.user.
 *
 * JWT payload shape (v3):
 *   { uid, email, isPlatformAdmin, orgId?, role? }
 *
 * orgId and role are included when the token was issued in an org context.
 * Backend route protection still uses orgRoleMiddleware (DB lookup) as
 * the source of truth — JWT role is for frontend convenience.
 */
function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Unauthorized — no token provided" });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        // decoded: { uid, email, isPlatformAdmin, orgId?, role?, iat, exp }
        // Normalize: many controllers use .userId, JWT has .uid — alias both
        decoded.userId = decoded.userId || decoded.uid;
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ message: "Unauthorized — invalid or expired token" });
    }
}

module.exports = authMiddleware;
