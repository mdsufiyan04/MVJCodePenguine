#!/usr/bin/env node
/**
 * Diagnostic: show applied migrations + re-run any errored ones verbosely.
 * Usage: node scripts/check-migrations.js
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.test") });

const { Pool } = require("pg");
const fs = require("fs");

const globalPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const MIGRATIONS_DIR = path.join(__dirname, "../migrations");

async function main() {
  const { rows: orgs } = await globalPool.query(
    "SELECT id, name, slug, db_connection_string FROM organizations WHERE is_approved = true AND db_connection_string IS NOT NULL"
  );

  for (const org of orgs) {
    console.log(`\n══ ${org.name} (${org.slug}) ══`);
    const pool = new Pool({ connectionString: org.db_connection_string, ssl: { rejectUnauthorized: false } });

    try {
      // Ensure migrations table exists
      await pool.query(`
        CREATE TABLE IF NOT EXISTS _migrations (
          id SERIAL PRIMARY KEY,
          filename TEXT NOT NULL UNIQUE,
          applied_at TIMESTAMP DEFAULT now()
        )
      `);

      const { rows: applied } = await pool.query("SELECT filename FROM _migrations ORDER BY filename");
      const appliedSet = new Set(applied.map(r => r.filename));

      // Get all org migrations (003+)
      const files = fs.readdirSync(MIGRATIONS_DIR)
        .filter(f => f.endsWith(".sql") && /^\d{3}_/.test(f))
        .sort()
        .filter(f => parseInt(f.substring(0, 3), 10) >= 3);

      const pending = files.filter(f => !appliedSet.has(f));
      const done = files.filter(f => appliedSet.has(f));

      console.log(`  Applied: ${done.length}, Pending: ${pending.length}`);

      if (pending.length > 0) {
        console.log("  Pending migrations:");
        pending.forEach(f => console.log(`    - ${f}`));
      }

      // Show if any files in _migrations no longer exist on disk
      applied.forEach(r => {
        if (!files.includes(r.filename)) {
          console.log(`  ⚠️  In DB but not on disk: ${r.filename}`);
        }
      });

      // Try running pending ones verbosely
      for (const f of pending) {
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
        try {
          await pool.query("BEGIN");
          await pool.query(sql);
          await pool.query("INSERT INTO _migrations (filename) VALUES ($1)", [f]);
          await pool.query("COMMIT");
          console.log(`  ✅ Applied: ${f}`);
        } catch (err) {
          await pool.query("ROLLBACK");
          console.error(`  ❌ FAILED: ${f}`);
          console.error(`     Error: ${err.message}`);
        }
      }

    } finally {
      await pool.end();
    }
  }

  await globalPool.end();
}

main().catch(err => {
  console.error("Fatal:", err.message);
  process.exit(1);
});
