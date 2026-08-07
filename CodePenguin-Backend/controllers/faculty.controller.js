/**
 * faculty.controller.js
 *
 * Handles org-level faculty management for admins.
 */

const globalPool = require("../config/db");
const { sendAdminInviteEmail } = require("../services/email.service");
const { isEmailDomainAllowed, domainErrorMessage } = require("../utils/domainHelper");
const crypto = require("crypto");

// Build invite link using FRONTEND_BASE_URL env var.
// The template supports {slug} as a placeholder replaced by the org slug.
function buildInviteLink(slug, token) {
  const base = (process.env.FRONTEND_BASE_URL || "http://{slug}.lvh.me:3000")
    .replace("{slug}", slug);
  return `${base}/accept-invite?token=${token}`;
}

/**
 * GET /api/org/faculty
 * List all faculty members for the org from the global org_members table.
 * Returns { faculty: [...] }
 */
async function listFaculty(req, res) {
  const orgId = req.orgId;
  if (!orgId) return res.status(400).json({ message: "Missing org context" });

  try {
    const result = await globalPool.query(
      `SELECT
         om.user_id AS "userId",
         u.name AS full_name,
         u.email,
         om.department AS "departmentCode",
         om.is_substitute_admin,
         om.joined_at AS created_at
       FROM organization_members om
       JOIN users u ON u.id = om.user_id
       WHERE om.organization_id = $1
         AND om.role = 'faculty'
         AND om.is_active = true
       ORDER BY u.name`,
      [orgId]
    );
    return res.json({ faculty: result.rows });
  } catch (err) {
    console.error("listFaculty error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * POST /api/org/faculty/invite
 * Admin invites a faculty member by email + department.
 * Body: { email, department }
 *
 * The invite token stores role='faculty'.
 * On accept, the user gets the faculty role in organization_members.
 */
async function inviteFaculty(req, res) {
  const orgId = req.orgId;
  const requesterId = req.user.uid;
  const { email: rawEmail, department, permissions = [] } = req.body;
  const email = rawEmail?.toLowerCase().trim();

  if (!email) return res.status(400).json({ message: "email is required" });
  if (!department || typeof department !== "string" || !department.trim()) {
    return res.status(400).json({ message: "department is required" });
  }

  try {
    // 1. Get org info
    const orgResult = await globalPool.query(
      "SELECT id, name, slug, restrict_domain, allowed_domains FROM organizations WHERE id = $1 AND is_active = true",
      [orgId]
    );
    if (orgResult.rowCount === 0) {
      return res.status(404).json({ message: "Organization not found" });
    }
    const org = orgResult.rows[0];

    // 2. Domain check
    if (org.restrict_domain && !isEmailDomainAllowed(email, org.allowed_domains)) {
      return res.status(400).json({ message: domainErrorMessage(org.allowed_domains) });
    }

    // 3. Check if already a member (any role)
    const existing = await globalPool.query(
      `SELECT u.id, om.role FROM users u
       JOIN organization_members om ON om.user_id = u.id
       WHERE LOWER(u.email) = $1 AND om.organization_id = $2 AND om.is_active = true`,
      [email, orgId]
    );
    if (existing.rowCount > 0) {
      const existingRole = existing.rows[0].role;
      const existingRoleLabel = existingRole === "super_admin" ? "Super Admin" :
                                existingRole === "admin" ? "Admin" : "Faculty";
      return res.status(409).json({ message: `This user is already a ${existingRoleLabel} in this organization` });
    }

    // 4. Invalidate previous unused faculty invites for this email + org
    await globalPool.query(
      `UPDATE org_invites SET used = true WHERE org_id = $1 AND email = $2 AND role = 'faculty' AND used = false`,
      [orgId, email]
    );

    // 5. Create 7-day invite token
    const token = crypto.randomBytes(32).toString("hex");
    await globalPool.query(
      `INSERT INTO org_invites (org_id, email, token, role, department, permissions, expires_at)
       VALUES ($1, $2, $3, 'faculty', $4, $5, NOW() + INTERVAL '7 DAYS')`,
      [orgId, email, token, department, JSON.stringify(permissions)]
    );

    // 6. Build invite link and send email
    const inviteLink = buildInviteLink(org.slug, token);

    const inviterResult = await globalPool.query(
      "SELECT name, email FROM users WHERE id = $1", [requesterId]
    );
    const inviterName = inviterResult.rows[0]?.name || inviterResult.rows[0]?.email || "Your admin";

    await sendAdminInviteEmail({
      to: email,
      inviterName,
      orgName: org.name,
      inviteLink,
      department: department,
      roleLabel: "Faculty",
    });

    return res.status(200).json({
      message: `Faculty invite sent to ${email} for ${department} department`,
      inviteLink,
    });
  } catch (err) {
    console.error("inviteFaculty error:", err.message);
    return res.status(500).json({ message: err.message || "Internal server error" });
  }
}

/**
 * GET /api/org/faculty/members
 * List all admin + faculty members for the org.
 * - super_admin sees: admins + faculty (all depts)
 * - admin sees: faculty only (all depts, not just their own)
 * Returns { members: [...] }
 */
async function listMembers(req, res) {
  const orgId = req.orgId;
  const callerRole = req.role; // set by orgRoleMiddleware as req.role
  if (!orgId) return res.status(400).json({ message: "Missing org context" });

  // Determine which roles to return
  const rolesToFetch = callerRole === "super_admin"
    ? ["admin", "faculty"]
    : ["faculty"];

  const placeholders = rolesToFetch.map((_, i) => `$${i + 2}`).join(",");

  try {
    const result = await globalPool.query(
      `SELECT
         om.user_id         AS "userId",
         u.name             AS full_name,
         u.email,
         om.role,
         om.department      AS "departmentCode",
         om.is_substitute_admin,
         om.joined_at       AS created_at
       FROM organization_members om
       JOIN users u ON u.id = om.user_id
       WHERE om.organization_id = $1
         AND om.role IN (${placeholders})
         AND om.is_active = true
       ORDER BY om.role, u.name`,
      [orgId, ...rolesToFetch]
    );

    const members = result.rows;

    // Enrich with per-user permissions from the org DB (user_permission_overrides)
    if (members.length > 0) {
      const userIds = members.map(m => m.userId);
      const permResult = await req.orgPool.query(
        `SELECT user_id, permissions FROM user_permission_overrides WHERE user_id = ANY($1)`,
        [userIds]
      );
      const permMap = {};
      for (const row of permResult.rows) {
        permMap[row.user_id] = Array.isArray(row.permissions) ? row.permissions : [];
      }
      for (const m of members) {
        m.permissions = permMap[m.userId] || [];
      }
    }

    return res.json({ members });
  } catch (err) {
    console.error("listMembers error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * GET /api/org/faculty/invites
 * List pending (unused, non-expired) invites for this org.
 */
async function listInvites(req, res) {
  const orgId = req.orgId;
  if (!orgId) return res.status(400).json({ message: "Missing org context" });
  try {
    const result = await globalPool.query(
      `SELECT token, email, role, department, permissions, created_at, expires_at
       FROM org_invites
       WHERE org_id = $1 AND used = false AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json({ invites: result.rows });
  } catch (err) {
    console.error("listInvites error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * DELETE /api/org/faculty/invites/:token
 * Revoke a pending invite.
 */
async function revokeInvite(req, res) {
  const orgId = req.orgId;
  const { token } = req.params;
  if (!orgId) return res.status(400).json({ message: "Missing org context" });
  try {
    const result = await globalPool.query(
      `UPDATE org_invites SET used = true
       WHERE token = $1 AND org_id = $2 AND used = false
       RETURNING email, role`,
      [token, orgId]
    );
    if (result.rowCount === 0) return res.status(404).json({ message: "Invite not found or already used" });
    return res.json({ message: "Invite revoked", invite: result.rows[0] });
  } catch (err) {
    console.error("revokeInvite error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * POST /api/org/faculty/invites/:token/resend
 * Resend invite email and extend expiry by 7 days.
 */
async function resendInvite(req, res) {
  const orgId = req.orgId;
  const requesterId = req.user.uid;
  const { token } = req.params;
  if (!orgId) return res.status(400).json({ message: "Missing org context" });
  try {
    const inviteResult = await globalPool.query(
      `UPDATE org_invites
       SET expires_at = NOW() + INTERVAL '7 DAYS'
       WHERE token = $1 AND org_id = $2 AND used = false
       RETURNING email, role, department`,
      [token, orgId]
    );
    if (inviteResult.rowCount === 0) return res.status(404).json({ message: "Invite not found or already used" });
    const invite = inviteResult.rows[0];

    const [orgRes, inviterRes] = await Promise.all([
      globalPool.query("SELECT name, slug FROM organizations WHERE id = $1", [orgId]),
      globalPool.query("SELECT name, email FROM users WHERE id = $1", [requesterId]),
    ]);
    const org = orgRes.rows[0];
    const inviteLink = buildInviteLink(org.slug, token);
    const inviterName = inviterRes.rows[0]?.name || inviterRes.rows[0]?.email || "Admin";

    await sendAdminInviteEmail({
      to: invite.email,
      inviterName,
      orgName: org.name,
      inviteLink,
      department: invite.department,
      roleLabel: invite.role === "admin" ? "Admin" : "Faculty",
    });

    return res.json({ message: `Invite resent to ${invite.email}`, inviteLink });
  } catch (err) {
    console.error("resendInvite error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * DELETE /api/org/faculty/members/:userId
 * Super admin removes a member from the org (soft delete).
 * Cannot remove other super_admins.
 */
async function removeMember(req, res) {
  const orgId = req.orgId;
  const { userId } = req.params;
  if (!orgId) return res.status(400).json({ message: "Missing org context" });
  try {
    // Fetch current role to prevent removing super admins
    const check = await globalPool.query(
      `SELECT role FROM organization_members
       WHERE user_id = $1 AND organization_id = $2 AND is_active = true`,
      [userId, orgId]
    );
    if (check.rowCount === 0) {
      return res.status(404).json({ message: "Member not found" });
    }
    if (check.rows[0].role === "super_admin") {
      return res.status(403).json({ message: "Super admins cannot be removed this way" });
    }

    await globalPool.query(
      `UPDATE organization_members SET is_active = false
       WHERE user_id = $1 AND organization_id = $2`,
      [userId, orgId]
    );

    return res.json({ message: "Member removed successfully" });
  } catch (err) {
    console.error("removeMember error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

module.exports = { listFaculty, inviteFaculty, listMembers, listInvites, revokeInvite, resendInvite, removeMember };
