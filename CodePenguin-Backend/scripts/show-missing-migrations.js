#!/usr/bin/env node
/**
 * Shows which migration files are NOT yet in _migrations for each org.
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.test") });

const { Pool } = require("pg");
const fs = require("fs");

const globalPool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const MIGRATIONS_DIR = path.join(__dirname, "../migrations");

async function main() {
  const { rows: orgs } = await globalPool.query(
    "SELECT id, name, slug, db_connection_string FROM organizations WHERE is_approved = true AND db_connection_string IS NOT NULL"
  );

  const diskFiles = fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith(".sql") && /^\d{3}_/.test(f))
    .sort()
    .filter(f => parseInt(f.substring(0, 3), 10) >= 3);

  for (const org of orgs) {
    const orgPool = new Pool({ connectionString: org.db_connection_string, ssl: { rejectUnauthorized: false } });
    try {
      await orgPool.query(`
        CREATE TABLE IF NOT EXISTS _migrations (
          id SERIAL PRIMARY KEY, filename TEXT NOT NULL UNIQUE, applied_at TIMESTAMP DEFAULT now()
        )
      `);
      const { rows } = await orgPool.query("SELECT filename FROM _migrations ORDER BY filename");
      const applied = new Set(rows.map(r => r.filename));
      const missing = diskFiles.filter(f => !applied.has(f));

      console.log(`\nOrg: ${org.name} (${org.slug})`);
      console.log(`  Applied: ${applied.size} / ${diskFiles.length}`);
      if (missing.length > 0) {
        console.log(`  NOT applied (${missing.length}):`);
        missing.forEach(f => console.log(`    - ${f}`));
      } else {
        console.log("  All up to date");
      }
    } catch (e) {
      console.log(`  ERROR connecting: ${e.message}`);
    } finally {
      await orgPool.end();
    }
  }
  await globalPool.end();
}

main().catch(e => { console.error(e.message); process.exit(1); });
