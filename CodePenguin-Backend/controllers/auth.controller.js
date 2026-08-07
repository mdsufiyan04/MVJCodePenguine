const jwt = require("jsonwebtoken");
const globalPool = require("../config/db");
const { generateOtp, storeOtp, checkCooldown, validateOtp } = require("../services/otp.service");
const { sendOtpEmail } = require("../services/email.service");
const { isEmailDomainAllowed, domainErrorMessage } = require("../utils/domainHelper");

// ──────────────────────────────────────────────
// POST /api/auth/request-otp
// ──────────────────────────────────────────────
async function requestOtp(req, res) {
    try {
        const { email: rawEmail } = req.body;
        const email = rawEmail?.toLowerCase().trim();

        // 1. Validate email format
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ message: "Invalid email format" });
        }

        // 2. Domain restriction — enforced by context.middleware (req.org is set)
        if (req.org && req.org.restrict_domain) {
            if (!isEmailDomainAllowed(email, req.org.allowed_domains)) {
                return res.status(403).json({
                    message: domainErrorMessage(req.org.allowed_domains),
                });
            }
        }

        // 3. 60-second cooldown check
        const { onCooldown, waitSeconds } = await checkCooldown(email);
        if (onCooldown) {
            return res.status(429).json({
                message: `Please wait ${waitSeconds} second(s) before requesting another OTP`,
            });
        }

        // 4. Generate and store OTP
        const otp = generateOtp();
        await storeOtp(email, otp);

        // 5. Send OTP email
        await sendOtpEmail(email, otp);

        return res.status(200).json({ message: "OTP sent successfully" });
    } catch (err) {
        console.error("requestOtp error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/auth/verify-otp
// ──────────────────────────────────────────────
async function verifyOtp(req, res) {
    try {
        const { email: rawEmail, otp } = req.body;
        const email = rawEmail?.toLowerCase().trim();

        if (!email || !otp) {
            return res.status(400).json({ message: "Email and OTP are required" });
        }

        // 1. Validate OTP
        const result = await validateOtp(email, otp);
        if (!result.valid) {
            return res.status(result.status).json({ message: result.reason });
        }

        // 2. Check if user already exists in global DB
        const userResult = await globalPool.query(
            "SELECT id, email, name, avatar_url, is_platform_admin, is_active FROM users WHERE email = $1",
            [email]
        );

        if (userResult.rows.length > 0) {
            // ── Existing user ──
            const user = userResult.rows[0];

            if (!user.is_active) {
                return res.status(403).json({ message: "Your account has been deactivated" });
            }

            // Update last_login_at
            await globalPool.query(
                "UPDATE users SET last_login_at = now() WHERE id = $1",
                [user.id]
            );

            // Auto-enroll in org if logging in via subdomain and not already a member
            if (req.orgId) {
                await autoEnrollInOrg(user.id, req.orgId, req.orgType);
            }

            // Resolve org role for current context
            const orgRole = req.orgId ? await getOrgRole(user.id, req.orgId) : null;

            const token = generateToken(user, req.orgId, orgRole);
            const orgs = await getUserOrganizations(user.id);

            // Check for a pending invite (invited as admin/faculty but logged in directly)
            const pendingInvite = await checkPendingInvite(email);

            return res.status(200).json({
                message: "Login successful",
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    avatarUrl: user.avatar_url,
                    isPlatformAdmin: user.is_platform_admin,
                    role: orgRole,
                },
                organizations: orgs,
                orgId: req.orgId || null,
                context: req.orgId ? { orgId: req.orgId, orgType: req.orgType } : { global: true },
                ...(pendingInvite && { pendingInvite }),
            });
        }

        // ── New user → complete profile ──
        // Also check for pending invite — new users who were invited should still see the accept flow
        const pendingInviteNew = await checkPendingInvite(email);

        return res.status(200).json({
            message: "OTP verified. Please complete your profile.",
            requiresProfileCompletion: true,
            email,
            orgContext: req.orgId ? { orgId: req.orgId, orgType: req.orgType } : null,
            ...(pendingInviteNew && { pendingInvite: pendingInviteNew }),
        });
    } catch (err) {
        console.error("verifyOtp error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/auth/complete-profile
// ──────────────────────────────────────────────
async function completeProfile(req, res) {
    try {
        const { email: rawEmail, name, usn: rawUsn, orgId, orgType } = req.body;
        const email = rawEmail?.toLowerCase().trim();
        // USN: uppercase, keep only alphanumeric (trim spaces) — e.g. "1mj70cs001" → "1MJ70CS001"
        const usn   = rawUsn ? rawUsn.trim().toUpperCase() : null;

        if (!email || !name) {
            return res.status(400).json({ message: "Required fields: email, name" });
        }

        // Check if user already exists
        const existing = await globalPool.query(
            "SELECT id FROM users WHERE email = $1",
            [email]
        );
        if (existing.rows.length > 0) {
            return res.status(409).json({ message: "User already exists" });
        }

        const client = await globalPool.connect();
        try {
            await client.query("BEGIN");

            // Insert new user (UUID auto-generated); store usn if provided
            const result = await client.query(
                `INSERT INTO users (email, name, usn, last_login_at)
                 VALUES ($1, $2, $3, now())
                 RETURNING id, email, name, usn, avatar_url, is_platform_admin`,
                [email, name, usn]
            );

            const user = result.rows[0];

            // Auto-enroll in org if coming from subdomain
            const effectiveOrgId   = orgId   || req.orgId;
            const effectiveOrgType = orgType || req.orgType;
            if (effectiveOrgId) {
                await autoEnrollInOrg(user.id, effectiveOrgId, effectiveOrgType, client);
            }

            await client.query("COMMIT");

            // ── Backfill user_id in assessment_invitees for this email ──────────
            // Individual email invites store null user_id until the invitee logs in
            // for the first time. Now that they have an account, patch those rows so
            // getMyAssessments and result leaderboards can join on user_id too.
            if (req.orgPool) {
                try {
                    await req.orgPool.query(
                        `UPDATE assessment_invitees
                         SET user_id  = $1,
                             full_name = COALESCE(full_name, $2)
                         WHERE LOWER(email) = $3
                           AND user_id IS NULL`,
                        [user.id, name, email]
                    );
                    console.log(`[completeProfile] Backfilled assessment_invitees for ${email}`);
                } catch (backfillErr) {
                    // Non-fatal — access still works via email match
                    console.warn(`[completeProfile] invitee backfill skipped: ${backfillErr.message}`);
                }
            }


            // Resolve org role
            const orgRole = effectiveOrgId ? await getOrgRole(user.id, effectiveOrgId) : null;

            const token = generateToken(user, effectiveOrgId, orgRole);
            const orgs  = await getUserOrganizations(user.id);

            return res.status(201).json({
                message: "Profile created successfully",
                token,
                user: {
                    id:              user.id,
                    email:           user.email,
                    name:            user.name,
                    usn:             user.usn,
                    avatarUrl:       user.avatar_url,
                    isPlatformAdmin: user.is_platform_admin,
                    role:            orgRole,
                },
                organizations: orgs,
                orgId:   effectiveOrgId   || null,
                context: effectiveOrgId
                    ? { orgId: effectiveOrgId, orgType: effectiveOrgType }
                    : { global: true },
            });
        } catch (err) {
            await client.query("ROLLBACK");
            throw err;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error("completeProfile error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// POST /api/auth/request-org
// Two-track org registration (multipart/form-data)
// Files:  logo (field: logo), ID proof (field: idProof)
// Public — no auth required
// ──────────────────────────────────────────────
async function requestOrg(req, res) {
    try {
        const {
            // ── Common ──────────────────────────────────
            orgName, orgType, officialEmail,
            contactName, contactPhone, contactDesignation,
            city, state, country, website, message, agreedToTerms,

            // ── College-specific ────────────────────────
            institutionSubType,   // 'Engineering College'|'University'|'Polytechnic'|'School'|'Other'
            governanceType,       // 'Government'|'Private'|'Autonomous'
            orgCode,              // AISHE / DTE code
            affiliatedUniversity,
            naacGrade,            // 'A++'|'A+'|'A'|'B++'|'B+'|'B'|'C'|'N/A'
            nbaAccredited,        // "true"|"false"
            finalYearStudents,
            requiredAccess,       // JSON array string or comma-separated

            // ── Company-specific ───────────────────────
            companySubType,       // 'Hiring Company'|'Training Partner'|'Assessment Partner'|'EdTech'|'Startup'|'MNC'|'Other'
            cinNumber,
            gstNumber,
            companySize,          // '1-50'|'50-200'|'200+'
            hiringIntent,         // JSON array string or comma-separated
            expectedStudents,
        } = req.body;

        // ── Required common fields ─────────────────────
        const missing = [];
        if (!orgName) missing.push("orgName");
        if (!orgType) missing.push("orgType");
        if (!officialEmail) missing.push("officialEmail");
        if (!contactName) missing.push("contactName");
        if (!contactPhone) missing.push("contactPhone");
        if (!city) missing.push("city");
        if (!state) missing.push("state");
        if (!country) missing.push("country");
        if (missing.length > 0) {
            return res.status(400).json({ message: `Missing required fields: ${missing.join(", ")}` });
        }

        if (!["college", "company"].includes(orgType)) {
            return res.status(400).json({ message: "orgType must be 'college' or 'company'" });
        }

        if (agreedToTerms !== "true" && agreedToTerms !== true) {
            return res.status(400).json({ message: "You must agree to the Terms of Service" });
        }

        // ── Email validation + domain block ──────────────
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail)) {
            return res.status(400).json({ message: "Invalid email format" });
        }
        const blockedDomains = [
            "gmail.com", "yahoo.com", "yahoo.in", "hotmail.com", "outlook.com",
            "live.com", "aol.com", "icloud.com", "mail.com", "protonmail.com",
            "zoho.com", "yandex.com", "gmx.com", "rediffmail.com", "msn.com",
        ];
        const emailDomain = officialEmail.split("@")[1].toLowerCase();
        if (blockedDomains.includes(emailDomain)) {
            return res.status(400).json({ message: "Please use your official institutional or company email address, not a personal one" });
        }

        // ── Cloudinary uploads (logo + idProof) ──────────
        const { uploadOrgLogo } = require("../services/cloudinary.service");
        const tempSlug = orgName.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 40);
        let logoUrl = null;
        let idProofUrl = null;
        if (req.files?.logo?.[0]) {
            logoUrl = await uploadOrgLogo(req.files.logo[0].buffer, `req_logo_${tempSlug}`);
        }
        if (req.files?.idProof?.[0]) {
            idProofUrl = await uploadOrgLogo(req.files.idProof[0].buffer, `req_proof_${tempSlug}`);
        }

        // ── Build type-specific metadata ─────────────────
        let metadata = {};

        if (orgType === "college") {
            const collegeMissing = [];
            if (!institutionSubType) collegeMissing.push("institutionSubType");
            if (!governanceType) collegeMissing.push("governanceType");
            if (collegeMissing.length > 0) {
                return res.status(400).json({ message: `Missing college fields: ${collegeMissing.join(", ")}` });
            }

            const validSubTypes = ["Engineering College", "University", "Polytechnic", "School", "Other"];
            if (!validSubTypes.includes(institutionSubType)) {
                return res.status(400).json({ message: `institutionSubType must be one of: ${validSubTypes.join(", ")}` });
            }
            const validGovTypes = ["Government", "Private", "Autonomous"];
            if (!validGovTypes.includes(governanceType)) {
                return res.status(400).json({ message: `governanceType must be one of: ${validGovTypes.join(", ")}` });
            }

            let parsedAccess = [];
            if (requiredAccess) {
                try { parsedAccess = JSON.parse(requiredAccess); }
                catch { parsedAccess = requiredAccess.split(",").map(s => s.trim()).filter(Boolean); }
            }

            metadata = {
                institution_sub_type: institutionSubType,
                governance_type: governanceType,
                org_code: orgCode || null,
                affiliated_university: affiliatedUniversity || null,
                naac_grade: naacGrade || null,
                nba_accredited: nbaAccredited === "true",
                final_year_students: finalYearStudents ? parseInt(finalYearStudents) : null,
                required_access: parsedAccess,
            };

        } else if (orgType === "company") {
            if (!companySubType) {
                return res.status(400).json({ message: "Missing company field: companySubType" });
            }
            const validCompanyTypes = ["Hiring Company", "Training Partner", "Assessment Partner", "EdTech", "Startup", "MNC", "Other"];
            if (!validCompanyTypes.includes(companySubType)) {
                return res.status(400).json({ message: `companySubType must be one of: ${validCompanyTypes.join(", ")}` });
            }
            const validSizes = ["1-50", "50-200", "200+"];
            if (companySize && !validSizes.includes(companySize)) {
                return res.status(400).json({ message: `companySize must be one of: ${validSizes.join(", ")}` });
            }

            let parsedIntent = [];
            if (hiringIntent) {
                try { parsedIntent = JSON.parse(hiringIntent); }
                catch { parsedIntent = hiringIntent.split(",").map(s => s.trim()).filter(Boolean); }
            }

            metadata = {
                company_sub_type: companySubType,
                cin_number: cinNumber || null,
                gst_number: gstNumber || null,
                company_size: companySize || null,
                hiring_intent: parsedIntent,
                expected_students: expectedStudents ? parseInt(expectedStudents) : null,
            };
        }

        const requestedBy = req.user?.uid || null;

        const result = await globalPool.query(
            `INSERT INTO org_registration_requests
               (org_name, org_type, official_email, contact_name, contact_phone,
                contact_designation, city, state, country, website,
                logo_url, id_proof_url, agreed_to_terms, message, metadata, requested_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
             RETURNING id, org_name, org_type, official_email, status, created_at`,
            [
                orgName, orgType, officialEmail, contactName, contactPhone,
                contactDesignation || null, city, state, country, website || null,
                logoUrl, idProofUrl, true, message || null, metadata, requestedBy,
            ]
        );

        return res.status(201).json({
            message: "Organization registration request submitted. You will be notified once reviewed.",
            request: result.rows[0],
        });
    } catch (err) {
        console.error("requestOrg error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}


// ──────────────────────────────────────────────
// GET /api/auth/me
// Returns the authenticated user's profile + org memberships
// ──────────────────────────────────────────────
async function getMe(req, res) {
    try {
        const userResult = await globalPool.query(
            "SELECT id, email, name, avatar_url, is_platform_admin, created_at, last_login_at FROM users WHERE id = $1",
            [req.user.uid]
        );

        if (userResult.rowCount === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        const user = userResult.rows[0];
        const orgs = await getUserOrganizations(user.id);

        // Resolve current org role if accessed via subdomain
        const orgRole = req.orgId ? await getOrgRole(user.id, req.orgId) : null;

        return res.status(200).json({
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                avatarUrl: user.avatar_url,
                isPlatformAdmin: user.is_platform_admin,
                role: orgRole,
                createdAt: user.created_at,
                lastLoginAt: user.last_login_at,
            },
            organizations: orgs,
            orgId: req.orgId || null,
        });
    } catch (err) {
        console.error("getMe error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

/**
 * Generate JWT with user identity + optional org context.
 * Role is included for frontend convenience; backend always re-validates from DB.
 */
function generateToken(user, orgId = null, role = null) {
    const payload = {
        uid: user.id,
        email: user.email,
        isPlatformAdmin: user.is_platform_admin || false,
    };

    if (orgId) payload.orgId = orgId;
    if (role) payload.role = role;

    return jwt.sign(
        payload,
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRY || "24h" }
    );
}

/**
 * Auto-enroll a user in an org when they log in via subdomain.
 * College → role: 'student'
 * Company → role: 'candidate'
 * Does nothing if already a member.
 */
async function autoEnrollInOrg(userId, orgId, orgType, client = globalPool) {
    const role = orgType === "company" ? "candidate" : "student";
    await client.query(
        `INSERT INTO organization_members (user_id, organization_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, organization_id) DO NOTHING`,
        [userId, orgId, role]
    );
}

/**
 * Fetch all org memberships for a user.
 */
async function getUserOrganizations(userId) {
    const result = await globalPool.query(
        `SELECT o.id, o.name, o.slug, o.org_type, o.logo_url,
                o.restrict_domain, o.allowed_domains,
                om.role, om.joined_at
         FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id
         WHERE om.user_id = $1 AND o.is_active = true AND om.is_active = true
         ORDER BY om.joined_at`,
        [userId]
    );
    return result.rows;
}

/**
 * Get a user's role in a specific org.
 * Returns the role string or null if not a member.
 */
async function getOrgRole(userId, orgId) {
    const result = await globalPool.query(
        `SELECT role FROM organization_members
         WHERE user_id = $1 AND organization_id = $2 AND is_active = true`,
        [userId, orgId]
    );
    return result.rowCount > 0 ? result.rows[0].role : null;
}

/**
 * Check if an email has a pending (unused, non-expired) invite.
 * Returns { token, role, orgSlug } or null.
 */
async function checkPendingInvite(email) {
    const result = await globalPool.query(
        `SELECT oi.token, oi.role, o.slug AS "orgSlug"
         FROM org_invites oi
         JOIN organizations o ON o.id = oi.org_id
         WHERE LOWER(oi.email) = $1
           AND oi.used = false
           AND oi.expires_at > NOW()
         ORDER BY oi.created_at DESC
         LIMIT 1`,
        [email]
    );
    return result.rowCount > 0 ? result.rows[0] : null;
}

module.exports = { requestOtp, verifyOtp, completeProfile, requestOrg, getMe };
