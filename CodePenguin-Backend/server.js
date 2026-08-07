const path = require("path");
// ENV file selection:
//   NODE_ENV=local       → .env.local  (lvh.me localhost)
//   NODE_ENV=production  → .env.prod   (codepenguin.tech)
//   anything else        → .env.test   (beta.codepenguin.tech)
const envFile =
  process.env.NODE_ENV === "production" ? ".env.prod" :
  process.env.NODE_ENV === "local"      ? ".env.local" :
                                          ".env.test";
require("dotenv").config({ path: path.resolve(__dirname, envFile) });
console.log(`[env] Loaded ${envFile} (NODE_ENV=${process.env.NODE_ENV || "development"})`);

const express = require("express");
const cors = require("cors");
const cron = require("node-cron");
const globalPool = require("./config/db");
const { closeAllPools } = require("./config/org-db-manager");
const judge0 = require("./services/judge0.service");

// ── Routes ────────────────────────────────────
const authRoutes = require("./routes/auth.routes");
const questionRoutes = require("./routes/question.routes");
const submissionRoutes = require("./routes/submission.routes");
const organizationRoutes = require("./routes/organization.routes");
const demoRoutes = require("./routes/demo.routes");
const platformAdminRoutes = require("./routes/platform-admin.routes");
const inviteRoutes = require("./routes/invite.routes");
const subjectRoutes = require("./routes/subject.routes");
const assessmentRoutes = require("./routes/assessment.routes");
const studentAssessmentRoutes = require("./routes/assessment-student.routes");
const orgQuestionRoutes = require("./routes/org-question.routes");
const globalSubjectRoutes = require("./routes/global-subject.routes");
const globalQuestionRoutes = require("./routes/global-question.routes");
const globalAssessmentRoutes = require("./routes/global-assessment.routes");
const studentRoutes = require("./routes/student.routes");
const classRoutes = require("./routes/class.routes");
const departmentRoutes = require("./routes/department.routes");
const electiveRoutes = require("./routes/elective.routes");
const facultyRoutes = require("./routes/faculty.routes");

// ── Middleware ────────────────────────────────
const contextMiddleware = require("./middleware/context.middleware");

const app = express();
const PORT = process.env.PORT || 5000;

// ── CORS ──────────────────────────────────────
app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);

        const allowed =
            origin === "http://localhost:3000" ||
            origin === "http://localhost:5173" ||
            /^http:\/\/localhost:\d+$/.test(origin) ||
            /^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
            /^http:\/\/lvh\.me:\d+$/.test(origin) ||
            /^http:\/\/.*\.lvh\.me:\d+$/.test(origin) ||
            origin === "https://code-penguin.com" ||
            /^https:\/\/.*\.code-penguin\.com$/.test(origin) ||
            origin === "https://codepenguin.tech" ||
            /^https:\/\/.*\.codepenguin\.tech$/.test(origin);

        if (allowed) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true,
}));

app.use(express.json({ limit: process.env.MAX_REQUEST_BODY || "5mb" }));

// ── Health Check (before all middleware — no DB needed) ──
app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok", message: "CodePenguin API running" });
});

// ── Server Time (before context middleware — no auth needed) ──
// Clients use this to compute clock offset and avoid local-time issues.
// serverNow = Date.now() + (serverTime - clientTime)  computed once on load.
app.get("/api/time", (req, res) => {
    const now = new Date();
    res.json({
        serverTime: now.toISOString(),   // ISO-8601
        serverMs:   now.getTime(),       // Unix ms — used for offset math
        timezone:   "Asia/Kolkata",
    });
});

// ── Layer 1: Context Middleware (runs on ALL routes) ──
// Extracts subdomain → fetches org → attaches req.org, req.orgId, req.orgPool
app.use(contextMiddleware);

// ── Routes ────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/platform-admin", platformAdminRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/demo-requests", demoRoutes);
app.use("/api/invite", inviteRoutes);

// ── Global (platform-wide) routes ─────────────
app.use("/api/subjects", globalSubjectRoutes);
app.use("/api/questions/bank", globalQuestionRoutes);   // MUST be before /api/questions
app.use("/api/assessments", globalAssessmentRoutes);

// ── Global question bank (unified questions table — MCQ + coding + all types) ──
app.use("/api/questions", questionRoutes);

// ── Org-scoped routes (require subdomain context) ─
app.use("/api/org/subjects", subjectRoutes);
// Student-facing assessment routes (soft gate — inviteeAccessMiddleware):
//   GET /my, POST/:id/start, GET/:id/take, POST/:id/answer, etc.
// MUST be registered BEFORE assessmentRoutes so /my isn’t swallowed by /:id
app.use("/api/org/assessments", studentAssessmentRoutes);
// Admin/faculty assessment management (strict gate — orgRoleMiddleware)
app.use("/api/org/assessments", assessmentRoutes);
app.use("/api/org/questions", orgQuestionRoutes);
app.use("/api/org/students", studentRoutes);
app.use("/api/org/departments", departmentRoutes);
app.use("/api/org/classes", classRoutes);
app.use("/api/org/electives", electiveRoutes);
app.use("/api/org/faculty", facultyRoutes);
app.use("/api/org/permissions", require("./routes/permission.routes"));

// ── Public Config (org list for frontend) ─────
app.get("/api/config", async (req, res) => {
    try {
        const result = await globalPool.query(
            `SELECT id, name, slug, logo_url, org_type, restrict_domain, allowed_domains
             FROM organizations WHERE is_active = true AND is_approved = true ORDER BY name`
        );
        res.json({ organizations: result.rows });
    } catch (err) {
        console.error("Config endpoint error:", err.message);
        res.status(500).json({ message: "Internal server error" });
    }
});

// ── Subdomain Config (frontend resolves slug → org) ──
app.get("/api/config/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const result = await globalPool.query(
            `SELECT id, name, slug, logo_url, org_type, restrict_domain, allowed_domains
             FROM organizations WHERE slug = $1 AND is_active = true AND is_approved = true`,
            [slug]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Organization not found" });
        }

        const org = result.rows[0];
        res.json({
            organization: {
                id: org.id,
                name: org.name,
                slug: org.slug,
                logoUrl: org.logo_url,
                orgType: org.org_type,
                restrictDomain: org.restrict_domain,
                allowedDomains: org.allowed_domains,
            },
        });
    } catch (err) {
        console.error("Config slug endpoint error:", err.message);
        res.status(500).json({ message: "Internal server error" });
    }
});

// ── Root ──────────────────────────────────────
app.get("/", (req, res) => {
    res.status(200).json({
        status: "ok",
        message: "CodePenguin Backend is running 🐧",
        version: "2.0.0",
        architecture: "hybrid-multi-db",
    });
});

// ── OTP Cleanup Cron (every 10 minutes) ───────
// We explicitly acquire a fresh client each run to avoid "Connection terminated
// due to connection timeout" errors that occur when Neon's serverless proxy
// silently closes idle pool connections between cron firings.
cron.schedule("*/10 * * * *", async () => {
    let client;
    try {
        client = await globalPool.connect();
        const result = await client.query(
            `DELETE FROM otp_verification
             WHERE expires_at < NOW()
                OR is_used = true
                OR created_at < NOW() - INTERVAL '1 day'`

        );
        if (result.rowCount > 0) {
            console.log(`🧹 Cleaned up ${result.rowCount} expired/used OTP(s)`);
        }
    } catch (err) {
        // Log but don't crash — this is a background maintenance task.
        // "Connection terminated" is benign: the next cron firing will succeed.
        console.warn("OTP cleanup warning (non-fatal):", err.message);
    } finally {
        if (client) client.release();
    }
});

// ── Daily DB Backup Cron (3:00 AM) ────────────
// Dumps primary Neon DB → codepenguin-test-backup Neon project.
// Only runs if BACKUP_DATABASE_URL is configured — safe to leave in all envs.
cron.schedule("0 3 * * *", async () => {
    if (!process.env.BACKUP_DATABASE_URL) return; // skip if not configured
    console.log("🗄️  Starting nightly DB backup...");
    try {
        const { execSync } = require("child_process");
        const path = require("path");
        execSync(`node "${path.join(__dirname, "scripts", "backup-to-neon.cjs")}"`, {
            stdio: "inherit",
        });
        console.log("🗄️  Nightly backup complete.");
    } catch (err) {
        console.error("🗄️  Backup cron failed (non-fatal):", err.message);
    }
});

// ── Graceful Shutdown ─────────────────────────
process.on("SIGTERM", async () => {
    console.log("🛑 SIGTERM received. Closing pools...");
    await closeAllPools();
    await globalPool.end();
    process.exit(0);
});

process.on("SIGINT", async () => {
    console.log("🛑 SIGINT received. Closing pools...");
    await closeAllPools();
    await globalPool.end();
    process.exit(0);
});

// ── Start Server ──────────────────────────────
app.listen(PORT, async () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📦 Architecture: Hybrid Multi-DB (Global + Per-Org Neon Projects)`);
    await judge0.initialize();
});
