/**
 * Org Middleware — Extracts organization context from requests.
 *
 * Reads `X-Org-Id` header, verifies:
 *  1. Org exists and is active
 *  2. Authenticated user is a member of this org
 *  3. Attaches req.org, req.orgSchema, req.orgRole
 *
 * Use this middleware on org-scoped routes (MCQ, theory, org submissions).
 */
const pool = require("../config/db");

async function orgMiddleware(req, res, next) {
    try {
        const orgId = req.headers["x-org-id"];

        if (!orgId) {
            return res.status(400).json({
                message: "Missing X-Org-Id header. Select an organization first.",
            });
        }

        // 1. Verify org exists and is active
        const orgResult = await pool.query(
            `SELECT id, name, slug, schema_name, restrict_domain, allowed_domains, is_active
             FROM organizations WHERE id = $1`,
            [orgId]
        );

        if (orgResult.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }

        const org = orgResult.rows[0];

        if (!org.is_active) {
            return res.status(403).json({ message: "Organization is deactivated" });
        }

        // 2. Verify user is a member (req.user comes from auth middleware)
        if (req.user) {
            const memberResult = await pool.query(
                `SELECT role FROM organization_members
                 WHERE user_id = $1 AND organization_id = $2`,
                [req.user.userId, orgId]
            );

            if (memberResult.rowCount === 0) {
                return res.status(403).json({
                    message: "You are not a member of this organization",
                });
            }

            req.orgRole = memberResult.rows[0].role;
        }

        // 3. Attach org context to request
        req.org = org;
        req.orgSchema = org.schema_name;

        next();
    } catch (err) {
        console.error("Org middleware error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = orgMiddleware;
