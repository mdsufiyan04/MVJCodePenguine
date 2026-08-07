/**
 * db.js — Global Database Pool
 *
 * This pool connects to codepenguin_main (the global Neon project).
 * It holds: users, organizations, organization_members, otp_verification,
 *           coding_questions, user_global_profile, org_registration_requests.
 *
 * Per-org pools are managed separately by config/org-db-manager.js.
 */
const { Pool, types } = require("pg");

// ── Override timestamp parsing ─────────────────
// By default node-postgres converts TIMESTAMP columns to JS Date objects,
// which always serialize to UTC (adding "Z" suffix).
// We override this to return the raw string from PostgreSQL — no conversion.
types.setTypeParser(1114, (val) => val); // TIMESTAMP WITHOUT TIME ZONE

const globalPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }, // required for Neon
  max: 5,                            // keep low — Neon free tier has limited compute
  idleTimeoutMillis: 10000,          // release idle connections quickly so Neon can auto-suspend
  connectionTimeoutMillis: 10000,    // 10s timeout (Neon cold-start can take 5-8s)
  // NOTE: do NOT set keepAlive:true — it prevents Neon's compute from auto-suspending,
  //       which drains your monthly compute allowance even when idle.
});

// Set IST timezone so now() matches stored IST timestamps
globalPool.on("connect", (client) => {
  client.query("SET timezone = 'Asia/Kolkata'");
});

// Test connection on startup
globalPool.query("SELECT NOW()")
  .then(() => console.log("✅ Connected to Global DB (codepenguin_main)"))
  .catch((err) => console.error("❌ Global DB connection error:", err.message));

module.exports = globalPool;
