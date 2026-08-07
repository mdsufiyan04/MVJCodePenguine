#!/usr/bin/env node
/**
 * migrate-global.js
 *
 * CLI: Run pending GLOBAL migrations against the global (codepenguin_main) DB.
 * Global migrations live in: /migrations/global/
 *
 * These are migrations that ONLY touch the global DB — things like:
 *   - Changes to the users table (email constraints, new columns)
 *   - Changes to the organizations table
 *   - Enum type additions (org_member_role, etc.)
 *
 * Migration tracking is stored in a _global_migrations table
 * inside the global DB itself.
 *
 * Usage:
 *   node scripts/migrate-global.js          # run all pending global migrations
 *   node scripts/migrate-global.js --list   # list available migrations
 *   node scripts/migrate-global.js --dry-run # show pending without running
 *
 * NOTE: ALTER TYPE ... ADD VALUE cannot run inside a transaction in PostgreSQL.
 * This script runs each migration OUTSIDE a transaction to support enum changes.
 * If a migration fails midway, re-running is safe because all DDL uses IF NOT EXISTS.
 */

const path = require("path");
const envFile = process.env.NODE_ENV === "production" ? ".env.prod" : ".env.test";
require("dotenv").config({ path: path.resolve(__dirname, "..", envFile) });

const { Pool } = require("pg");
const fs = require("fs");

const GLOBAL_MIGRATIONS_DIR = path.join(__dirname, "../migrations/global");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// ── Helpers ─────────────────────────────────────────────────────

function getGlobalMigrationFiles() {
  if (!fs.existsSync(GLOBAL_MIGRATIONS_DIR)) {
    console.error(`❌ Global migrations directory not found: ${GLOBAL_MIGRATIONS_DIR}`);
    process.exit(1);
  }
  return fs
    .readdirSync(GLOBAL_MIGRATIONS_DIR)
    .filter(f => f.endsWith(".sql") && /^\d{3}_/.test(f))
    .sort()
    .map(f => ({
      filename: f,
      filepath: path.join(GLOBAL_MIGRATIONS_DIR, f),
    }));
}

async function ensureTrackingTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _global_migrations (
      id          SERIAL PRIMARY KEY,
      filename    TEXT NOT NULL UNIQUE,
      applied_at  TIMESTAMPTZ DEFAULT now()
    )
  `);
}

async function getApplied() {
  const { rows } = await pool.query("SELECT filename FROM _global_migrations ORDER BY filename");
  return new Set(rows.map(r => r.filename));
}

// ── Main ─────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes("--dry-run");
  const isList   = args.includes("--list");

  const files = getGlobalMigrationFiles();

  if (isList) {
    console.log(`\n📋 Global migrations (${files.length} files):\n`);
    files.forEach(f => console.log(`  ${f.filename}`));
    console.log();
    return;
  }

  await ensureTrackingTable();
  const applied = await getApplied();

  const pending = files.filter(f => !applied.has(f.filename));
  const skipped = files.filter(f => applied.has(f.filename));

  console.log(`\n🌐 Global DB Migrations`);
  console.log(`   Applied : ${skipped.length}`);
  console.log(`   Pending : ${pending.length}`);

  if (pending.length === 0) {
    console.log("\n✅ All global migrations already applied.\n");
    return;
  }

  if (isDryRun) {
    console.log("\n📋 Pending (dry-run — not applied):");
    pending.forEach(f => console.log(`  - ${f.filename}`));
    console.log();
    return;
  }

  console.log("\nRunning pending global migrations...\n");

  const results = { applied: [], errors: [] };

  for (const migration of pending) {
    const sql = fs.readFileSync(migration.filepath, "utf8");
    try {
      // NOTE: No BEGIN/COMMIT — ALTER TYPE ADD VALUE is not transactional in PG
      await pool.query(sql);
      await pool.query("INSERT INTO _global_migrations (filename) VALUES ($1)", [migration.filename]);
      console.log(`  ✅ ${migration.filename}`);
      results.applied.push(migration.filename);
    } catch (err) {
      console.error(`  ❌ ${migration.filename}: ${err.message}`);
      results.errors.push({ file: migration.filename, error: err.message });
      // Continue — let the user see all errors at once
    }
  }

  console.log("\n══════════════════════════════════");
  console.log("  Global Migration Summary");
  console.log("══════════════════════════════════");
  console.log(`  Applied : ${results.applied.length}`);
  console.log(`  Errors  : ${results.errors.length}`);
  if (results.errors.length > 0) {
    results.errors.forEach(e => console.log(`  ⚠️  ${e.file}: ${e.error}`));
    process.exitCode = 1;
  }
  console.log();
}

main()
  .catch(err => {
    console.error("Fatal error:", err.message);
    process.exit(1);
  })
  .finally(() => pool.end());
