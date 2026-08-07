/**
 * run-missing-migrations.cjs
 * Applies migrations 027, 029, 030, 031 to bring the backup DB schema
 * up to date with the production schema.
 */
"use strict";

require("dotenv").config({ path: ".env.local" });
const fs   = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
});

const MIGRATIONS = [
    "027_coding_question_limits.sql",
    "029_coding_industry_fields.sql",
    "030_per_language_templates.sql",
    "031_solution_code_per_lang_and_validation.sql",
];

async function main() {
    const client = await pool.connect();
    try {
        for (const file of MIGRATIONS) {
            const sqlPath = path.join(__dirname, "..", "migrations", file);
            const sql = fs.readFileSync(sqlPath, "utf8");
            console.log(`\n➤  Running ${file}...`);
            await client.query(sql);
            console.log(`   ✅ Done.`);
        }

        // Verify columns now exist
        const res = await client.query(
            `SELECT column_name FROM information_schema.columns
             WHERE table_name='question_code_details'
             ORDER BY ordinal_position`
        );
        console.log("\n✅ Final question_code_details columns:");
        res.rows.forEach(r => console.log("  -", r.column_name));
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => { console.error("Fatal:", err.message); process.exit(1); });
