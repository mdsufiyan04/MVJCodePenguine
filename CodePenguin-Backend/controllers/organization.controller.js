const crypto = require("crypto");
const globalPool = require("../config/db");
const { sendAdminInviteEmail } = require("../services/email.service");
const { isEmailDomainAllowed, domainErrorMessage } = require("../utils/domainHelper");
const { VALID_DEPARTMENTS, getDeptDisplayName } = require("../utils/departments");

// Build invite link using FRONTEND_BASE_URL env var.
// The template supports {slug} as a placeholder replaced by the org slug.
function buildInviteLink(slug, token) {
  const base = (process.env.FRONTEND_BASE_URL || "http://{slug}.lvh.me:3000")
    .replace("{slug}", slug);
  return `${base}/accept-invite?token=${token}`;
}

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/organizations
 * Create a new organization and provision its schema.
 *
 * Body: { name, slug, allowedDomains?, restrictDomain?, logoUrl? }
 */
async function createOrganization(req, res) {
    try {
        const { name, slug, orgType, allowedDomains, restrictDomain, logoUrl, contactEmail } = req.body;

        if (!name || !slug || !orgType) {
            return res.status(400).json({
                message: "Required fields: name, slug, orgType",
            });
        }

        if (!["college", "company"].includes(orgType)) {
            return res.status(400).json({ message: "orgType must be 'college' or 'company'" });
        }

        // Check for duplicate slug
        const existing = await globalPool.query(
            "SELECT id FROM organizations WHERE slug = $1",
            [slug]
        );
        if (existing.rowCount > 0) {
            return res.status(409).json({ message: "Organization slug already exists" });
        }

        // Note: org is created without db_connection_string (set when platform admin approves)
        const result = await globalPool.query(
            `INSERT INTO organizations (name, slug, org_type, restrict_domain, allowed_domains, logo_url, contact_email, is_approved)
             VALUES ($1, $2, $3, $4, $5, $6, $7, false)
             RETURNING id, name, slug, org_type, is_approved`,
            [
                name,
                slug,
                orgType,
                restrictDomain !== undefined ? restrictDomain : true,
                allowedDomains || [],
                logoUrl || null,
                contactEmail || null,
            ]
        );

        const org = result.rows[0];

        // Auto-add the creator as super_admin
        if (req.user) {
            await globalPool.query(
                `INSERT INTO organization_members (user_id, organization_id, role)
                 VALUES ($1, $2, 'super_admin')
                 ON CONFLICT (user_id, organization_id) DO NOTHING`,
                [req.user.uid, org.id]
            );
        }

        return res.status(201).json({
            message: "Organization registered. Pending platform admin approval.",
            organization: org,
        });
    } catch (err) {
        console.error("Create org error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/organizations
 * List all active organizations (public).
 */
async function listOrganizations(req, res) {
    try {
        const result = await globalPool.query(
            `SELECT id, name, slug, logo_url, org_type, restrict_domain, allowed_domains
             FROM organizations
             WHERE is_active = true AND is_approved = true
             ORDER BY name`
        );
        return res.status(200).json({ organizations: result.rows });
    } catch (err) {
        console.error("List orgs error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/organizations/:id
 * Get org details.
 */
async function getOrganization(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid organization ID format" });
        }
        const result = await globalPool.query(
            `SELECT id, name, slug, logo_url, org_type, restrict_domain, allowed_domains, is_active, created_at
             FROM organizations WHERE id = $1`,
            [id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }
        return res.status(200).json({ organization: result.rows[0] });
    } catch (err) {
        console.error("Get org error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/organizations/:id/join
 * Current user joins an organization.
 */
async function joinOrganization(req, res) {
    try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ message: "Invalid organization ID format" });
        }
        const orgResult = await globalPool.query(
            "SELECT id, org_type, restrict_domain, allowed_domains FROM organizations WHERE id = $1 AND is_active = true AND is_approved = true",
            [id]
        );
        if (orgResult.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }
        const org = orgResult.rows[0];
        if (org.restrict_domain) {
            const userResult = await globalPool.query(
                "SELECT email FROM users WHERE id = $1",
                [req.user.uid]
            );
            if (!isEmailDomainAllowed(userResult.rows[0].email, org.allowed_domains)) {
                return res.status(403).json({
                    message: domainErrorMessage(org.allowed_domains),
                });
            }
        }
        const role = org.org_type === "company" ? "candidate" : "student";
        await globalPool.query(
            `INSERT INTO organization_members (user_id, organization_id, role)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id, organization_id) DO NOTHING`,
            [req.user.uid, id, role]
        );
        return res.status(200).json({ message: "Joined organization successfully" });
    } catch (err) {
        console.error("Join org error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/organizations/:id/members
 * Add or update a member's role (RBAC enforced).
 * Body: { userId, role }
 */
async function addMember(req, res) {
    try {
        const { id } = req.params;
        const { userId, role } = req.body;
        const requesterId = req.user.uid;

        if (!userId || !role) {
            return res.status(400).json({ message: "userId and role are required" });
        }

        const validRoles = ["super_admin", "admin", "student", "candidate"];
        if (!validRoles.includes(role)) {
            return res.status(400).json({ message: `Invalid role. Allowed: ${validRoles.join(", ")}` });
        }

        const requesterMember = await globalPool.query(
            "SELECT role FROM organization_members WHERE user_id = $1 AND organization_id = $2",
            [requesterId, id]
        );

        if (requesterMember.rowCount === 0) {
            return res.status(403).json({ message: "You are not a member of this organization" });
        }

        const requesterRole = requesterMember.rows[0].role;

        if (requesterRole === "student" || requesterRole === "candidate") {
            return res.status(403).json({ message: "Students/candidates cannot manage members" });
        }
        if (requesterRole === "admin" && ["admin", "super_admin"].includes(role)) {
            return res.status(403).json({ message: "Admins can only add students or candidates" });
        }

        await globalPool.query(
            `INSERT INTO organization_members (user_id, organization_id, role)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id, organization_id) DO UPDATE SET role = $3`,
            [userId, id, role]
        );

        return res.status(200).json({ message: `Member role updated to ${role}` });
    } catch (err) {
        console.error("Add member error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * POST /api/organizations/:id/invite-admin
 * Super admin invites someone as admin by email.
 * Body: { email, department }
 */
async function sendAdminInvite(req, res) {
    try {
        const { id: orgId } = req.params;
        const { email: rawEmail, department, permissions = [] } = req.body;
        const email = rawEmail?.toLowerCase().trim();
        const requesterId = req.user.uid;

        if (!email) {
            return res.status(400).json({ message: "email is required" });
        }

        // Validate department exists — just require it to be non-empty;
        // the org DB is the source of truth for valid departments
        if (!department || !department.trim()) {
            return res.status(400).json({ message: "department is required" });
        }

        if (!UUID_REGEX.test(orgId)) {
            return res.status(400).json({ message: "Invalid organization ID format" });
        }

        // 1. Check requester is super_admin of this org
        const requesterMember = await globalPool.query(
            "SELECT role FROM organization_members WHERE user_id = $1 AND organization_id = $2 AND is_active = true",
            [requesterId, orgId]
        );
        if (requesterMember.rowCount === 0 || requesterMember.rows[0].role !== "super_admin") {
            return res.status(403).json({ message: "Only super admins can invite admins" });
        }

        // 2. Get org details
        const orgResult = await globalPool.query(
            "SELECT id, name, slug, restrict_domain, allowed_domains FROM organizations WHERE id = $1 AND is_active = true",
            [orgId]
        );
        if (orgResult.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }
        const org = orgResult.rows[0];

        // 2b. Domain enforcement
        if (org.restrict_domain && !isEmailDomainAllowed(email, org.allowed_domains)) {
            return res.status(400).json({ message: domainErrorMessage(org.allowed_domains) });
        }

        // 3. Check if already a member (any role)
        const existingUser = await globalPool.query(
            `SELECT u.id, om.role FROM users u
             JOIN organization_members om ON om.user_id = u.id
             WHERE LOWER(u.email) = $1 AND om.organization_id = $2 AND om.is_active = true`,
            [email, orgId]  // email already lowercased above
        );
        if (existingUser.rowCount > 0) {
            const existingRole = existingUser.rows[0].role;
            const existingRoleLabel = existingRole === "super_admin" ? "Super Admin" :
                                      existingRole === "admin" ? "Admin" : "Faculty";
            return res.status(409).json({ message: `This user is already a ${existingRoleLabel} in this organization` });
        }

        // 4. Invalidate any previous unused admin invites for this email + org
        await globalPool.query(
            `UPDATE org_invites SET used = true WHERE org_id = $1 AND email = $2 AND used = false`,
            [orgId, email]
        );

        // 5. Generate invite token (7-day expiry) with department
        const token = crypto.randomBytes(32).toString("hex");
        await globalPool.query(
            `INSERT INTO org_invites (org_id, email, token, role, department, permissions, expires_at)
             VALUES ($1, $2, $3, 'admin', $4, $5, NOW() + INTERVAL '7 DAYS')`,
            [orgId, email, token, department, JSON.stringify(permissions)]
        );

        // 6. Build invite link and send email
        const inviteLink = buildInviteLink(org.slug, token);

        // Get inviter name
        const inviterResult = await globalPool.query(
            "SELECT name, email FROM users WHERE id = $1", [requesterId]
        );
        const inviterName = inviterResult.rows[0]?.name || inviterResult.rows[0]?.email || "Your admin";

        await sendAdminInviteEmail({
            to: email,
            inviterName,
            orgName: org.name,
            inviteLink,
            department: getDeptDisplayName(department),
        });

        return res.status(200).json({
            message: `Admin invite sent to ${email} for ${department} department`,
            inviteLink,
        });
    } catch (err) {
        console.error("sendAdminInvite error:", err);
        return res.status(500).json({ message: err.message || "Internal server error" });
    }
}

module.exports = {
    createOrganization,
    listOrganizations,
    getOrganization,
    joinOrganization,
    addMember,
    sendAdminInvite,
};

