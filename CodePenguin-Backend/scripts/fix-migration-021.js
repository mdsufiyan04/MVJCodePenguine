#!/usr/bin/env node
/**
 * One-time fix: mark 021_email_case_insensitive.sql as applied in all org DBs.
 *
 * Migration 021 targets the GLOBAL DB (users table), not per-org DBs.
 * It was accidentally included in the org migration sweep.
 * Since the SQL is a no-op for org DBs (no users table), we simply record
 * it as applied so the migrator stops retrying it.
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.test") });

const { Pool } = require("pg");

const globalPool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const FILENAME = "021_email_case_insensitive.sql";

async function main() {
  const { rows: orgs } = await globalPool.query(
    "SELECT id, name, slug, db_connection_string FROM organizations WHERE is_approved = true AND db_connection_string IS NOT NULL"
  );

  for (const org of orgs) {
    const orgPool = new Pool({ connectionString: org.db_connection_string, ssl: { rejectUnauthorized: false } });
    try {
      // Ensure _migrations table exists
      await orgPool.query(`
        CREATE TABLE IF NOT EXISTS _migrations (
          id SERIAL PRIMARY KEY, filename TEXT NOT NULL UNIQUE, applied_at TIMESTAMP DEFAULT now()
        )
      `);

      // Check if already marked
      const { rows } = await orgPool.query("SELECT 1 FROM _migrations WHERE filename = $1", [FILENAME]);
      if (rows.length > 0) {
        console.log(`  ✓ ${org.name} (${org.slug}): already marked`);
      } else {
        await orgPool.query("INSERT INTO _migrations (filename) VALUES ($1)", [FILENAME]);
        console.log(`  ✅ ${org.name} (${org.slug}): marked as applied`);
      }
    } catch (e) {
      console.error(`  ❌ ${org.name} (${org.slug}): ${e.message}`);
    } finally {
      await orgPool.end();
    }
  }

  await globalPool.end();
  console.log("\nDone.");
}

main().catch(e => { console.error(e.message); process.exit(1); });
