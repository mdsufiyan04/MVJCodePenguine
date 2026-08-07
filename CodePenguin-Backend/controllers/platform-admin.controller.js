/**
 * platform-admin.controller.js
 *
 * Handles all platform admin operations.
 * All functions here are protected by platformAdminMiddleware.
 *
 * Key responsibility: Approve org requests → provision org DB via Neon API.
 */

const crypto = require("crypto");
const globalPool = require("../config/db");
const { provisionOrgDb, createNeonProject } = require("../config/org-db-manager");
const { uploadOrgLogo } = require("../services/cloudinary.service");
const { sendInviteEmail } = require("../services/email.service");

// ──────────────────────────────────────────────
// GET /api/platform-admin/requests
// List org registration requests
// ──────────────────────────────────────────────
async function listRequests(req, res) {
    try {
        const { status = "pending" } = req.query;

        const result = await globalPool.query(
            `SELECT r.id, r.org_name, r.org_type, r.official_email AS contact_email, r.website,
                    r.message, r.status, r.created_at,
                    u.email AS requested_by_email, u.name AS requested_by_name
             FROM org_registration_requests r
             LEFT JOIN users u ON u.id = r.requested_by
             WHERE r.status = $1
             ORDER BY r.created_at DESC`,
            [status]
        );

        return res.status(200).json({ requests: result.rows });
    } catch (err) {
        console.error("listRequests error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PATCH /api/platform-admin/requests/:id/approve
// Approve an org request → auto-create Neon DB → provision → create org record
// Body: { slug } only — DB is created automatically
// ──────────────────────────────────────────────
async function approveRequest(req, res) {
    const { id } = req.params;
    const { slug } = req.body;

    if (!slug) {
        return res.status(400).json({ message: "slug is required (used as subdomain)" });
    }

    const client = await globalPool.connect();
    try {
        await client.query("BEGIN");

        // 1. Fetch the pending request
        const reqResult = await client.query(
            "SELECT * FROM org_registration_requests WHERE id = $1 AND status = 'pending'",
            [id]
        );
        if (reqResult.rowCount === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ message: "Request not found or already reviewed" });
        }
        const orgRequest = reqResult.rows[0];

        // 2. Check slug uniqueness
        const slugCheck = await client.query(
            "SELECT id FROM organizations WHERE slug = $1", [slug]
        );
        if (slugCheck.rowCount > 0) {
            await client.query("ROLLBACK");
            return res.status(409).json({ message: `Slug '${slug}' is already taken` });
        }

        // 3. Auto-create a new Neon project for this org
        console.log(`🔨 Creating Neon project for org: ${slug}...`);
        const { connectionString, projectId } = await createNeonProject(orgRequest.org_name, slug);

        // 4. Provision the org's database (run 002_org_db_template.sql)
        await provisionOrgDb(connectionString);

        // 5. Create the organization record in global DB (include logo_url from request)
        const emailDomain = orgRequest.official_email.split("@")[1].toLowerCase();
        const orgResult = await client.query(
            `INSERT INTO organizations
               (name, slug, org_type, contact_email, website, db_connection_string, logo_url, is_approved, is_active, restrict_domain, allowed_domains)
             VALUES ($1, $2, $3, $4, $5, $6, $7, true, true, true, ARRAY[$8])
             RETURNING id, name, slug, org_type, logo_url`,
            [
                orgRequest.org_name,
                slug,
                orgRequest.org_type,
                orgRequest.official_email,
                orgRequest.website,
                connectionString,
                orgRequest.logo_url || null,
                emailDomain,
            ]
        );
        const org = orgResult.rows[0];

        // 6. Mark request as approved
        await client.query(
            `UPDATE org_registration_requests
             SET status = 'approved', reviewed_by = $1, reviewed_at = now()
             WHERE id = $2`,
            [req.user.uid, id]
        );

        // 7. Auto-promote requester to super_admin if they have an account
        if (orgRequest.requested_by) {
            await client.query(
                `INSERT INTO organization_members (user_id, organization_id, role)
                 VALUES ($1, $2, 'super_admin')
                 ON CONFLICT (user_id, organization_id) DO UPDATE SET role = 'super_admin'`,
                [orgRequest.requested_by, org.id]
            );
        }

        // 8. Generate invite token and save to org_invites
        const token = crypto.randomBytes(32).toString("hex");
        await client.query(
            `INSERT INTO org_invites (org_id, email, token, expires_at)
             VALUES ($1, $2, $3, NOW() + INTERVAL '24 HOURS')`,
            [org.id, orgRequest.official_email.toLowerCase().trim(), token]
        );

        await client.query("COMMIT");

        // 9. Build invite link and send email (after commit so DB is consistent)
        const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
        const inviteLink = `${frontendUrl}/create-super-admin?token=${token}&org=${org.slug}`;

        // Fire-and-forget — don't block the response if email fails
        sendInviteEmail({
            to: orgRequest.official_email,
            contactName: orgRequest.contact_name,
            orgName: orgRequest.org_name,
            inviteLink,
        }).catch((err) => {
            console.error("Failed to send invite email:", err.message);
        });

        return res.status(200).json({
            message: "Organization approved and provisioned successfully",
            organization: org,
            neonProjectId: projectId,
            inviteLink,
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("approveRequest error:", err);
        return res.status(500).json({ message: err.message || "Internal server error" });
    } finally {
        client.release();
    }
}


// ──────────────────────────────────────────────
// PATCH /api/platform-admin/requests/:id/reject
// ──────────────────────────────────────────────
async function rejectRequest(req, res) {
    try {
        const { id } = req.params;
        const { reason } = req.body;

        const result = await globalPool.query(
            `UPDATE org_registration_requests
             SET status = 'rejected', reviewed_by = $1, reviewed_at = now(),
                 message = COALESCE($2, message)
             WHERE id = $3 AND status = 'pending'
             RETURNING id, org_name, status`,
            [req.user.uid, reason || null, id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Request not found or already reviewed" });
        }

        return res.status(200).json({ message: "Request rejected", request: result.rows[0] });
    } catch (err) {
        console.error("rejectRequest error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/platform-admin/orgs
// ──────────────────────────────────────────────
async function listOrgs(req, res) {
    try {
        const result = await globalPool.query(
            `SELECT o.id, o.name, o.slug, o.org_type, o.contact_email, o.website,
                    o.is_active, o.is_approved, o.created_at,
                    o.restrict_domain, o.allowed_domains,
                    -- Latest invite info (most recent invite per org)
                    inv.created_at  AS invite_sent_at,
                    inv.used        AS invite_used,
                    inv.expires_at  AS invite_expires_at,
                    -- Super admin exists?
                    CASE WHEN sa.user_id IS NOT NULL THEN true ELSE false END AS super_admin_created
             FROM organizations o
             LEFT JOIN LATERAL (
                SELECT created_at, used, expires_at
                FROM org_invites
                WHERE org_id = o.id
                ORDER BY created_at DESC
                LIMIT 1
             ) inv ON true
             LEFT JOIN LATERAL (
                SELECT user_id
                FROM organization_members
                WHERE organization_id = o.id AND role = 'super_admin' AND is_active = true
                LIMIT 1
             ) sa ON true
             ORDER BY o.created_at DESC`
        );

        // Derive inviteStatus for each org
        const organizations = result.rows.map(org => {
            let inviteStatus = 'not_sent';
            if (org.invite_sent_at) {
                if (org.invite_used) {
                    inviteStatus = 'used';
                } else if (new Date(org.invite_expires_at) < new Date()) {
                    inviteStatus = 'expired';
                } else {
                    inviteStatus = 'pending';
                }
            }

            return {
                id: org.id,
                name: org.name,
                slug: org.slug,
                orgType: org.org_type,
                contactEmail: org.contact_email,
                website: org.website,
                isActive: org.is_active,
                isApproved: org.is_approved,
                createdAt: org.created_at,
                restrictDomain: org.restrict_domain,
                allowedDomains: org.allowed_domains,
                inviteSentAt: org.invite_sent_at || null,
                inviteStatus,
                superAdminCreated: org.super_admin_created,
            };
        });

        return res.status(200).json({ organizations });
    } catch (err) {
        console.error("listOrgs error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PATCH /api/platform-admin/orgs/:id/deactivate
// ──────────────────────────────────────────────
async function deactivateOrg(req, res) {
    try {
        const result = await globalPool.query(
            "UPDATE organizations SET is_active = false WHERE id = $1 RETURNING id, name",
            [req.params.id]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Org not found" });
        return res.status(200).json({ message: "Organization deactivated", org: result.rows[0] });
    } catch (err) {
        console.error("deactivateOrg error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PATCH /api/platform-admin/orgs/:id/reactivate
// ──────────────────────────────────────────────
async function reactivateOrg(req, res) {
    try {
        const result = await globalPool.query(
            "UPDATE organizations SET is_active = true WHERE id = $1 RETURNING id, name",
            [req.params.id]
        );
        if (result.rowCount === 0) return res.status(404).json({ message: "Org not found" });
        return res.status(200).json({ message: "Organization reactivated", org: result.rows[0] });
    } catch (err) {
        console.error("reactivateOrg error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/platform-admin/orgs/:id/super-admin
// Assign super_admin role to a user in an org
// ──────────────────────────────────────────────
async function assignSuperAdmin(req, res) {
    try {
        const { id: orgId } = req.params;
        const { userId } = req.body;

        if (!userId) return res.status(400).json({ message: "userId is required" });

        await globalPool.query(
            `INSERT INTO organization_members (user_id, organization_id, role)
             VALUES ($1, $2, 'super_admin')
             ON CONFLICT (user_id, organization_id) DO UPDATE SET role = 'super_admin', is_active = true`,
            [userId, orgId]
        );

        return res.status(200).json({ message: "Super admin assigned successfully" });
    } catch (err) {
        console.error("assignSuperAdmin error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/platform-admin/users
// ──────────────────────────────────────────────
async function listUsers(req, res) {
    try {
        const { search, limit = 50, offset = 0 } = req.query;

        let query = `SELECT id, email, name, is_platform_admin, is_active, created_at, last_login_at
                     FROM users`;
        const params = [];

        if (search) {
            params.push(`%${search}%`);
            query += ` WHERE email ILIKE $1 OR name ILIKE $1`;
        }

        query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);

        const result = await globalPool.query(query, params);
        return res.status(200).json({ users: result.rows });
    } catch (err) {
        console.error("listUsers error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/platform-admin/stats
// ──────────────────────────────────────────────
async function getStats(req, res) {
    try {
        const [users, orgs, requests] = await Promise.all([
            globalPool.query("SELECT COUNT(*) FROM users"),
            globalPool.query("SELECT COUNT(*) FROM organizations WHERE is_active = true"),
            globalPool.query("SELECT COUNT(*) FROM org_registration_requests WHERE status = 'pending'"),
        ]);

        return res.status(200).json({
            stats: {
                totalUsers: parseInt(users.rows[0].count),
                activeOrgs: parseInt(orgs.rows[0].count),
                pendingRequests: parseInt(requests.rows[0].count),
            },
        });
    } catch (err) {
        console.error("getStats error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/platform-admin/orgs/:id/logo
// Upload org logo to Cloudinary
// Expects multipart/form-data with field: logo
// ──────────────────────────────────────────────
async function uploadLogo(req, res) {
    try {
        const { id } = req.params;

        // Get the org slug for use as Cloudinary public_id
        const orgResult = await globalPool.query(
            "SELECT id, slug FROM organizations WHERE id = $1",
            [id]
        );
        if (orgResult.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }
        const org = orgResult.rows[0];

        if (!req.file) {
            return res.status(400).json({ message: "No file uploaded. Send as multipart/form-data with field: logo" });
        }

        // Upload buffer to Cloudinary
        const logoUrl = await uploadOrgLogo(req.file.buffer, org.slug);

        // Save URL in global DB
        await globalPool.query(
            "UPDATE organizations SET logo_url = $1 WHERE id = $2",
            [logoUrl, id]
        );

        return res.status(200).json({
            message: "Logo uploaded successfully",
            logoUrl,
        });
    } catch (err) {
        console.error("uploadLogo error:", err);
        return res.status(500).json({ message: err.message || "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/platform-admin/orgs/:id/send-invite
// Generate invite token + send invite email for an approved org
// Works for already-approved orgs or to resend expired invites
// ──────────────────────────────────────────────
async function sendInvite(req, res) {
    const { id: orgId } = req.params;

    try {
        // 1. Fetch the org
        const orgResult = await globalPool.query(
            `SELECT o.id, o.name, o.slug, o.contact_email
             FROM organizations o
             WHERE o.id = $1 AND o.is_approved = true AND o.is_active = true`,
            [orgId]
        );
        if (orgResult.rowCount === 0) {
            return res.status(404).json({ message: "Approved organization not found" });
        }
        const org = orgResult.rows[0];

        // 2. Find the original request to get contact_name
        const reqResult = await globalPool.query(
            `SELECT contact_name, official_email FROM org_registration_requests
             WHERE org_name = $1 AND status = 'approved'
             ORDER BY created_at DESC LIMIT 1`,
            [org.name]
        );
        const contactName = reqResult.rows[0]?.contact_name || "Admin";
        const email = reqResult.rows[0]?.official_email || org.contact_email;

        if (!email) {
            return res.status(400).json({ message: "No email found for this organization" });
        }

        // 3. Invalidate any previous unused invites for this org
        await globalPool.query(
            `UPDATE org_invites SET used = true WHERE org_id = $1 AND used = false`,
            [org.id]
        );

        // 4. Generate new invite token
        const token = crypto.randomBytes(32).toString("hex");
        const normalizedEmail = email.toLowerCase().trim();
        await globalPool.query(
            `INSERT INTO org_invites (org_id, email, token, expires_at)
             VALUES ($1, $2, $3, NOW() + INTERVAL '24 HOURS')`,
            [org.id, normalizedEmail, token]
        );

        // 5. Build link and send email
        const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
        const inviteLink = `${frontendUrl}/create-super-admin?token=${token}&org=${org.slug}`;

        await sendInviteEmail({
            to: email,
            contactName,
            orgName: org.name,
            inviteLink,
        });

        return res.status(200).json({
            message: `Invite email sent to ${email}`,
            inviteLink,
        });
    } catch (err) {
        console.error("sendInvite error:", err);
        return res.status(500).json({ message: err.message || "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// PATCH /api/platform-admin/orgs/:id/domains
// Update restrict_domain + allowed_domains for an org
// Body: { restrictDomain: boolean, allowedDomains: string[] }
// ──────────────────────────────────────────────
async function updateOrgDomains(req, res) {
    try {
        const { id } = req.params;
        const { restrictDomain, allowedDomains } = req.body;

        if (typeof restrictDomain !== "boolean") {
            return res.status(400).json({ message: "restrictDomain must be a boolean" });
        }
        if (!Array.isArray(allowedDomains)) {
            return res.status(400).json({ message: "allowedDomains must be an array of strings" });
        }

        // Normalise: strip leading '@', lowercase, trim, remove empty
        const cleaned = allowedDomains
            .map(d => d.replace(/^@/, "").toLowerCase().trim())
            .filter(Boolean);

        const result = await globalPool.query(
            `UPDATE organizations
             SET restrict_domain = $1, allowed_domains = $2
             WHERE id = $3
             RETURNING id, name, restrict_domain, allowed_domains`,
            [restrictDomain, cleaned, id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }

        return res.status(200).json({
            message: "Domain settings updated successfully",
            organization: result.rows[0],
        });
    } catch (err) {
        console.error("updateOrgDomains error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// GET /api/platform-admin/orgs/:id/departments
// Returns the departments from an org's dedicated Neon DB.
// This is read-only for the platform admin portal.
// ──────────────────────────────────────────────
async function getOrgDepartments(req, res) {
    try {
        const { id } = req.params;

        // 1. Look up the org and its connection string
        const orgResult = await globalPool.query(
            `SELECT id, name, slug, db_connection_string
             FROM organizations WHERE id = $1 AND is_active = true`,
            [id]
        );
        if (orgResult.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }
        const org = orgResult.rows[0];

        if (!org.db_connection_string) {
            return res.status(200).json({ departments: [], message: "Org DB not provisioned yet" });
        }

        // 2. Connect to the org's own DB and fetch departments
        const { Pool } = require("pg");
        const orgPool = new Pool({
            connectionString: org.db_connection_string,
            ssl: { rejectUnauthorized: false },
            max: 2,
        });

        try {
            const deptResult = await orgPool.query(
                `SELECT id, name, code, head_of_dept, created_at
                 FROM departments
                 ORDER BY name ASC`
            );

            // Count members per dept from global DB
            const memberCounts = await globalPool.query(
                `SELECT dept_id, role, COUNT(*) as count
                 FROM organization_members
                 WHERE organization_id = $1 AND is_active = true AND dept_id IS NOT NULL
                 GROUP BY dept_id, role`,
                [id]
            );

            const countMap = {};
            for (const row of memberCounts.rows) {
                if (!countMap[row.dept_id]) countMap[row.dept_id] = {};
                countMap[row.dept_id][row.role] = parseInt(row.count);
            }

            const departments = deptResult.rows.map(d => ({
                ...d,
                memberCounts: countMap[d.id] || {},
            }));

            return res.status(200).json({ departments, orgName: org.name, orgSlug: org.slug });
        } finally {
            await orgPool.end();
        }
    } catch (err) {
        console.error("getOrgDepartments error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = {
    listRequests,
    approveRequest,
    rejectRequest,
    listOrgs,
    deactivateOrg,
    reactivateOrg,
    assignSuperAdmin,
    uploadLogo,
    listUsers,
    getStats,
    sendInvite,
    updateOrgDomains,
    getOrgDepartments,
};

