/**
 * apply-migrations-037-038.cjs
 * Applies migration 037 (drop legacy coding_questions tables)
 * and migration 038 (drop starter_code/language/solution_code from question_code_details)
 * to both the test-backup DB and the primary (prod) DB.
 */
require("dotenv").config({ path: ".env.local" });
const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

const MIGRATION_037 = fs.readFileSync(path.join(__dirname, "../migrations/037_drop_legacy_coding_tables.sql"), "utf8");
const MIGRATION_038 = fs.readFileSync(path.join(__dirname, "../migrations/038_drop_legacy_code_detail_fields.sql"), "utf8");

const DBS = [
    {
        label: "Active (test-backup)  ep-dark-truth",
        url: "postgresql://neondb_owner:npg_kscnoWuD72Ow@ep-dark-truth-ao1nw1k9.c-2.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
    },
    {
        label: "Primary (prod)        ep-twilight-union",
        url: "postgresql://neondb_owner:npg_ny6dDP5IwqLx@ep-twilight-union-a1qsm0ot-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full",
    },
];

async function runMigrationsOn({ label, url }) {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`DB: ${label}`);
    console.log("=".repeat(60));
    const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });

    try {
        // ── Migration 037 ──────────────────────────────────────
        console.log("\n[037] Dropping legacy coding_questions tables...");
        try {
            await pool.query(MIGRATION_037);
            console.log("  ✅ 037 applied (or tables already gone).");
        } catch (e) {
            console.log("  ⚠️  037 skipped:", e.message);
        }

        // ── Migration 038 ──────────────────────────────────────
        console.log("\n[038] Dropping legacy columns from question_code_details...");
        try {
            const result = await pool.query(MIGRATION_038);
            const cols = Array.isArray(result) ? result[result.length - 1]?.rows : result.rows;
            console.log("  ✅ 038 applied. Final question_code_details columns:");
            (cols || []).forEach(r => console.log(`     - ${r.column_name} (${r.data_type})`));
        } catch (e) {
            console.log("  ⚠️  038 skipped:", e.message);
        }

    } catch (err) {
        console.error(`  ❌ Connection failed: ${err.message}`);
    } finally {
        await pool.end();
    }
}

(async () => {
    for (const db of DBS) {
        await runMigrationsOn(db);
    }
    console.log("\n\nAll done.");
})();
