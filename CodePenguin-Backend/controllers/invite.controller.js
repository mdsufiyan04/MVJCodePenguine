/**
 * invite.controller.js
 *
 * Handles invite token validation and account creation via invite links.
 *
 * Routes:
 *   GET  /api/invite/validate?token=xxx  → validate invite link (returns role)
 *   POST /api/invite/create-super-admin  → create super-admin account + mark invite used
 *   POST /api/invite/accept              → accept any role invite (admin, etc.)
 */

const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const globalPool = require("../config/db");
const { isEmailDomainAllowed, domainErrorMessage } = require("../utils/domainHelper");

// ──────────────────────────────────────────────
// GET /api/invite/validate?token=xxx
// Public — called by frontend before showing the setup form
// ──────────────────────────────────────────────
async function validateInvite(req, res) {
    const { token } = req.query;

    if (!token) {
        return res.status(400).json({ message: "token is required" });
    }

    try {
        const result = await globalPool.query(
            `SELECT oi.*, o.name AS org_name, o.slug AS org_slug
             FROM org_invites oi
             JOIN organizations o ON o.id = oi.org_id
             WHERE oi.token = $1`,
            [token]
        );

        if (result.rowCount === 0) {
            return res.status(403).json({ message: "Invalid invite link" });
        }

        const invite = result.rows[0];

        if (invite.used) {
            return res.status(403).json({ message: "This invite link has already been used" });
        }

        if (new Date(invite.expires_at) < new Date()) {
            return res.status(403).json({ message: "This invite link has expired" });
        }

        return res.json({
            email: invite.email,
            orgId: invite.org_id,
            orgName: invite.org_name,
            orgSlug: invite.org_slug,
            role: invite.role || 'super_admin',
            department: invite.department || null,
            permissions: invite.permissions || [],
        });
    } catch (err) {
        console.error("validateInvite error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/invite/create-super-admin
// Public — called from the frontend setup page
// Body: { token, name }
// ──────────────────────────────────────────────
async function createSuperAdmin(req, res) {
    const { token, name } = req.body;

    if (!token || !name) {
        return res.status(400).json({ message: "token and name are required" });
    }

    const client = await globalPool.connect();
    try {
        await client.query("BEGIN");

        // 1. Fetch and validate invite
        const inviteResult = await client.query(
            `SELECT oi.*, o.restrict_domain, o.allowed_domains
             FROM org_invites oi
             JOIN organizations o ON o.id = oi.org_id
             WHERE oi.token = $1`,
            [token]
        );

        if (inviteResult.rowCount === 0) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: "Invalid invite link" });
        }

        const invite = inviteResult.rows[0];

        if (invite.used) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: "This invite link has already been used" });
        }

        if (new Date(invite.expires_at) < new Date()) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: "This invite link has expired" });
        }

        // Domain enforcement
        if (invite.restrict_domain && !isEmailDomainAllowed(invite.email, invite.allowed_domains)) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: domainErrorMessage(invite.allowed_domains) });
        }

        // 2. Check if user already exists (may have signed up separately)
        let user;
        const existingUser = await client.query(
            "SELECT id, email, name, avatar_url, is_platform_admin FROM users WHERE LOWER(email) = LOWER($1)",
            [invite.email]
        );

        if (existingUser.rowCount > 0) {
            user = existingUser.rows[0];
        } else {
            // 3a. Create new user
            const newUser = await client.query(
                `INSERT INTO users (email, name, last_login_at)
                 VALUES ($1, $2, now())
                 RETURNING id, email, name, avatar_url, is_platform_admin`,
                [invite.email, name]
            );
            user = newUser.rows[0];
        }

        // 3b. Assign super_admin role in the org
        await client.query(
            `INSERT INTO organization_members (user_id, organization_id, role)
             VALUES ($1, $2, 'super_admin')
             ON CONFLICT (user_id, organization_id) DO UPDATE SET role = 'super_admin', is_active = true`,
            [user.id, invite.org_id]
        );

        // 4. Mark invite as used
        await client.query(
            `UPDATE org_invites SET used = true WHERE token = $1`,
            [token]
        );

        await client.query("COMMIT");

        // 5. Issue JWT with org context + role
        const jwtToken = jwt.sign(
            {
                uid: user.id,
                email: user.email,
                isPlatformAdmin: user.is_platform_admin || false,
                orgId: invite.org_id,
                role: "super_admin",
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRY || "24h" }
        );

        console.log(`✅ Super admin created for org ${invite.org_id}: ${user.email}`);

        return res.status(201).json({
            message: "Super admin account created successfully",
            token: jwtToken,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                avatarUrl: user.avatar_url,
                isPlatformAdmin: user.is_platform_admin || false,
                role: "super_admin",
            },
            orgId: invite.org_id,
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("createSuperAdmin error:", err);
        return res.status(500).json({ message: "Internal server error" });
    } finally {
        client.release();
    }
}

// ──────────────────────────────────────────────
// POST /api/invite/accept
// Public — generic invite acceptance (works for admin, student, etc.)
// Body: { token, name }
// ──────────────────────────────────────────────
async function acceptInvite(req, res) {
    const { token, name } = req.body;

    if (!token || !name) {
        return res.status(400).json({ message: "token and name are required" });
    }

    const client = await globalPool.connect();
    try {
        await client.query("BEGIN");

        // 1. Fetch and validate invite
        const inviteResult = await client.query(
            `SELECT oi.*, o.name AS org_name, o.slug AS org_slug,
                    o.restrict_domain, o.allowed_domains
             FROM org_invites oi
             JOIN organizations o ON o.id = oi.org_id
             WHERE oi.token = $1`,
            [token]
        );

        if (inviteResult.rowCount === 0) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: "Invalid invite link" });
        }

        const invite = inviteResult.rows[0];

        if (invite.used) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: "This invite link has already been used" });
        }

        if (new Date(invite.expires_at) < new Date()) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: "This invite link has expired" });
        }

        // Domain enforcement
        if (invite.restrict_domain && !isEmailDomainAllowed(invite.email, invite.allowed_domains)) {
            await client.query("ROLLBACK");
            return res.status(403).json({ message: domainErrorMessage(invite.allowed_domains) });
        }

        const role = invite.role || "admin";
        const department = invite.department || null;

        // 2. Check if user already exists
        let user;
        const existingUser = await client.query(
            "SELECT id, email, name, avatar_url, is_platform_admin FROM users WHERE LOWER(email) = LOWER($1)",
            [invite.email]
        );

        if (existingUser.rowCount > 0) {
            user = existingUser.rows[0];
        } else {
            // 3a. Create new user
            const newUser = await client.query(
                `INSERT INTO users (email, name, last_login_at)
                 VALUES ($1, $2, now())
                 RETURNING id, email, name, avatar_url, is_platform_admin`,
                [invite.email, name]
            );
            user = newUser.rows[0];
        }

        // 3b. Assign the invited role + department in the org
        await client.query(
            `INSERT INTO organization_members (user_id, organization_id, role, department)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id, organization_id) DO UPDATE
               SET role = $3,
                   department = EXCLUDED.department,
                   is_active = true`,
            [user.id, invite.org_id, role, department || null]
        );

        // If no dept match, fall back to simple insert without dept
        // (handles cases where department is null or dept doesn't exist yet)

        // 3c. Apply per-member permission overrides in the org DB
        const invitePermissions = invite.permissions || [];
        if (Array.isArray(invitePermissions) && invitePermissions.length > 0 && req.orgPool) {
            try {
                await req.orgPool.query(
                    `INSERT INTO user_permission_overrides (user_id, permissions)
                     VALUES ($1, $2::jsonb)
                     ON CONFLICT (user_id) DO UPDATE
                       SET permissions = EXCLUDED.permissions`,
                    [user.id, JSON.stringify(invitePermissions)]
                );
                console.log(`✅ Applied ${invitePermissions.length} permission overrides for user ${user.id}`);
            } catch (permErr) {
                // Non-fatal — org may not have run migration 026 yet
                console.warn(`Permission override skipped: ${permErr.message}`);
            }
        }

        // 4. Mark invite as used
        await client.query(
            `UPDATE org_invites SET used = true WHERE token = $1`,
            [token]
        );

        await client.query("COMMIT");

        // 5. Issue JWT with org context + role
        const jwtToken = jwt.sign(
            {
                uid: user.id,
                email: user.email,
                isPlatformAdmin: user.is_platform_admin || false,
                orgId: invite.org_id,
                role,
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRY || "24h" }
        );

        console.log(`✅ ${role} created for org ${invite.org_id}: ${user.email}`);

        return res.status(201).json({
            message: `${role} account set up successfully`,
            token: jwtToken,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                avatarUrl: user.avatar_url,
                isPlatformAdmin: user.is_platform_admin || false,
                role,
            },
            orgId: invite.org_id,
            orgName: invite.org_name,
            orgSlug: invite.org_slug,
            department,
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("acceptInvite error:", err);
        return res.status(500).json({ message: "Internal server error" });
    } finally {
        client.release();
    }
}

module.exports = { validateInvite, createSuperAdmin, acceptInvite };
