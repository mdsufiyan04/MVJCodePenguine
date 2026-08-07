/**
 * Demo Request Controller
 * Handles the "Request a Demo" form submissions.
 * Stores lead in DB + sends email notification to founders.
 */
const globalPool = require("../config/db");

const { sendDemoNotificationEmail, sendDemoCompletedEmail } = require("../services/email.service");

/**
 * POST /api/demo-requests
 * Public endpoint — no auth required.
 */
async function createDemoRequest(req, res) {
    try {
        const {
            email,
            firstName,
            lastName,
            companyName,
            jobTitle,
            companySize,
            country,
            solutionInterest,
        } = req.body;

        // Validate required fields
        const missing = [];
        if (!email) missing.push("email");
        if (!firstName) missing.push("firstName");
        if (!lastName) missing.push("lastName");
        if (!companyName) missing.push("companyName");
        if (!jobTitle) missing.push("jobTitle");
        if (!companySize) missing.push("companySize");
        if (!country) missing.push("country");
        if (!solutionInterest) missing.push("solutionInterest");

        if (missing.length > 0) {
            return res.status(400).json({
                message: `Missing required fields: ${missing.join(", ")}`,
            });
        }

        // Email format check
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ message: "Invalid email format" });
        }

        // Block generic/personal email domains
        const blockedDomains = [
            "gmail.com", "yahoo.com", "yahoo.in", "hotmail.com", "outlook.com",
            "live.com", "aol.com", "icloud.com", "mail.com", "protonmail.com",
            "zoho.com", "yandex.com", "gmx.com", "rediffmail.com",
            "msn.com", "me.com", "inbox.com", "fastmail.com",
        ];

        const emailDomain = email.split("@")[1].toLowerCase();
        if (blockedDomains.includes(emailDomain)) {
            return res.status(400).json({
                message: "Please use your business or institutional email address",
            });
        }


        // Store in DB
        const result = await globalPool.query(
            `INSERT INTO demo_requests
             (email, first_name, last_name, company_name, job_title,
              company_size, country, solution_interest)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [email, firstName, lastName, companyName, jobTitle, companySize, country, solutionInterest]
        );

        const demoRequest = result.rows[0];

        // Send notification email to founders (async, don't block response)
        sendDemoNotificationEmail(demoRequest).catch((err) => {
            console.error("Failed to send demo notification email:", err.message);
        });

        return res.status(201).json({
            message: "Demo request submitted successfully! We'll get back to you soon.",
            id: demoRequest.id,
        });
    } catch (err) {
        console.error("Create demo request error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * GET /api/demo-requests
 * List all demo requests (admin, authenticated).
 */
async function listDemoRequests(req, res) {
    try {
        const { status, page = 1, limit = 20 } = req.query;
        const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
        const safePage = Math.max(parseInt(page) || 1, 1);
        const offset = (safePage - 1) * safeLimit;

        let query = `SELECT * FROM demo_requests`;
        const params = [];

        if (status) {
            query += ` WHERE status = $1`;
            params.push(status);
        }

        query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(safeLimit, offset);

        const result = await globalPool.query(query, params);

        // Count total
        let countQuery = `SELECT COUNT(*) FROM demo_requests`;
        const countParams = [];
        if (status) {
            countQuery += ` WHERE status = $1`;
            countParams.push(status);
        }
        const countResult = await globalPool.query(countQuery, countParams);
        const totalCount = parseInt(countResult.rows[0].count);

        return res.status(200).json({
            demoRequests: result.rows,
            pagination: {
                page: safePage,
                limit: safeLimit,
                totalCount,
                totalPages: Math.ceil(totalCount / safeLimit),
            },
        });
    } catch (err) {
        console.error("List demo requests error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

/**
 * PATCH /api/demo-requests/:id/status
 * Update demo request status (admin).
 * Body: { status: "contacted" | "scheduled" | "completed" | "rejected" }
 */
async function updateDemoStatus(req, res) {
    try {
        const { id } = req.params;
        const { status, notes } = req.body;

        const validStatuses = ["new", "contacted", "scheduled", "completed", "rejected"];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                message: `Invalid status. Valid: ${validStatuses.join(", ")}`,
            });
        }

        const result = await globalPool.query(
            `UPDATE demo_requests SET status = $1, notes = COALESCE($2, notes) WHERE id = $3 RETURNING *`,
            [status, notes || null, id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Demo request not found" });
        }

        // Fire onboarding email asynchronously when demo is marked completed
        if (status === "completed") {
            sendDemoCompletedEmail(result.rows[0]).catch((err) => {
                console.error("Failed to send demo-completed email:", err.message);
            });
        }

        return res.status(200).json({
            message: "Status updated",
            demoRequest: result.rows[0],
        });
    } catch (err) {
        console.error("Update demo status error:", err.message);
        return res.status(500).json({ message: "Internal server error" });
    }
}

module.exports = { createDemoRequest, listDemoRequests, updateDemoStatus };
