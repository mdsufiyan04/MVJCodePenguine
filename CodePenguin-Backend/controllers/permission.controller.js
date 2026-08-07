/**
 * permission.controller.js
 *
 * Manages RBAC permission mappings for an org.
 * Only super_admin can modify permissions.
 */

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/org/permissions
 * Returns all permissions and role→permission mappings for this org.
 */
async function getPermissions(req, res) {
    try {
        // 1. Get all permission definitions
        const permResult = await req.orgPool.query(
            `SELECT id, name, category, description FROM permissions ORDER BY category, name`
        );

        // 2. Get all role→permission mappings
        const rolePermResult = await req.orgPool.query(
            `SELECT rp.id, rp.role, p.name AS permission_name, p.category, rp.granted
             FROM role_permissions rp
             JOIN permissions p ON p.id = rp.permission_id
             ORDER BY rp.role, p.category, p.name`
        );

        // 3. Group by role
        const roleMap = {};
        for (const row of rolePermResult.rows) {
            if (!roleMap[row.role]) roleMap[row.role] = [];
            roleMap[row.role].push({
                permissionName: row.permission_name,
                category: row.category,
                granted: row.granted,
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                permissions: permResult.rows,
                rolePermissions: roleMap,
            },
        });
    } catch (err) {
        console.error("Get permissions error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

/**
 * GET /api/org/me/permissions
 * Returns the calling user's personal permission array from user_permission_overrides.
 * Super admins always get { permissions: null } (= unrestricted).
 */
async function getMyPermissions(req, res) {
    try {
        // Super admins are always unrestricted
        if (req.role === "super_admin") {
            return res.status(200).json({ permissions: null });
        }

        const result = await req.orgPool.query(
            `SELECT permissions FROM user_permission_overrides
             WHERE user_id = $1
             LIMIT 1`,
            [req.user.uid]
        );

        if (result.rowCount === 0) {
            // No override recorded — return empty (no permissions)
            return res.status(200).json({ permissions: [] });
        }

        const perms = result.rows[0].permissions;
        // permissions may be stored as JSON array or JSONB
        const permArray = Array.isArray(perms) ? perms : (perms || []);
        return res.status(200).json({ permissions: permArray });
    } catch (err) {
        console.error("getMyPermissions error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

/**
 * PUT /api/org/permissions/member/:userId
 * Super admin updates another member's personal permission overrides.
 * Body: { permissions: ["create_assessment", ...] }
 */
async function updateMemberPermissions(req, res) {
    try {
        const { userId } = req.params;
        const { permissions } = req.body;

        if (!userId) {
            return res.status(400).json({ success: false, error: "userId is required" });
        }
        if (!Array.isArray(permissions)) {
            return res.status(400).json({ success: false, error: "permissions must be an array" });
        }

        await req.orgPool.query(
            `INSERT INTO user_permission_overrides (user_id, permissions)
             VALUES ($1, $2::jsonb)
             ON CONFLICT (user_id)
             DO UPDATE SET permissions = EXCLUDED.permissions`,
            [userId, JSON.stringify(permissions)]
        );

        return res.status(200).json({ success: true, permissions });
    } catch (err) {
        console.error("updateMemberPermissions error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

/**
 * PUT /api/org/permissions
 * Update role→permission mappings.
 *
 * Body:
 * {
 *   "updates": [
 *     { "role": "faculty", "permissionName": "delete_question", "granted": true },
 *     { "role": "student", "permissionName": "view_all_results", "granted": false }
 *   ]
 * }
 */
async function updatePermissions(req, res) {
    try {
        const { updates } = req.body;

        if (!Array.isArray(updates) || updates.length === 0) {
            return res.status(400).json({
                success: false,
                error: "updates array is required: [{ role, permissionName, granted }]",
            });
        }

        const validRoles = ["super_admin", "admin", "faculty", "student", "candidate"];
        const applied = [];
        const errors = [];

        for (let i = 0; i < updates.length; i++) {
            const { role, permissionName, granted } = updates[i];

            if (!role || !validRoles.includes(role)) {
                errors.push({ index: i, error: `Invalid role: ${role}` });
                continue;
            }
            if (!permissionName) {
                errors.push({ index: i, error: "permissionName is required" });
                continue;
            }
            if (typeof granted !== "boolean") {
                errors.push({ index: i, error: "granted must be a boolean" });
                continue;
            }

            // Resolve permission ID
            const permResult = await req.orgPool.query(
                `SELECT id FROM permissions WHERE name = $1`,
                [permissionName]
            );

            if (permResult.rowCount === 0) {
                errors.push({ index: i, error: `Permission not found: ${permissionName}` });
                continue;
            }

            const permissionId = permResult.rows[0].id;

            // Upsert role_permissions
            await req.orgPool.query(
                `INSERT INTO role_permissions (role, permission_id, granted)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (role, permission_id)
                 DO UPDATE SET granted = EXCLUDED.granted`,
                [role, permissionId, granted]
            );

            applied.push({ role, permissionName, granted });
        }

        return res.status(200).json({
            success: true,
            data: {
                message: `${applied.length} permission(s) updated`,
                applied,
                errors: errors.length > 0 ? errors : undefined,
            },
        });
    } catch (err) {
        console.error("Update permissions error:", err.message);
        return res.status(500).json({ success: false, error: "Internal server error" });
    }
}

module.exports = { getPermissions, updatePermissions, getMyPermissions, updateMemberPermissions };
