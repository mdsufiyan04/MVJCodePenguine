#!/usr/bin/env node

/**
 * CLI: Run pending org migrations.
 *
 * Usage:
 *   node scripts/migrate-orgs.js          # migrate ALL approved orgs
 *   node scripts/migrate-orgs.js --org mvjce  # migrate a specific org by slug
 *   node scripts/migrate-orgs.js --list   # show available migration files
 */

const path = require("path");
const envFile = process.env.NODE_ENV === "production" ? ".env.prod" : ".env.test";
require("dotenv").config({ path: path.resolve(__dirname, "..", envFile) });

const { Pool } = require("pg");
const { runOrgMigrations, getOrgMigrationFiles } = require("../config/org-migrator");

const globalPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
});

async function main() {
    const args = process.argv.slice(2);

    // --list: show available migrations
    if (args.includes("--list")) {
        const files = getOrgMigrationFiles();
        console.log(`\n📋 Org migrations (${files.length} files):\n`);
        files.forEach(f => console.log(`  ${f.filename}`));
        console.log();
        process.exit(0);
    }

    // --org <slug>: migrate a specific org
    const orgIdx = args.indexOf("--org");
    const targetSlug = orgIdx !== -1 ? args[orgIdx + 1] : null;

    try {
        let query = `
            SELECT id, name, slug, db_connection_string
            FROM organizations
            WHERE is_approved = true AND db_connection_string IS NOT NULL
        `;
        const params = [];

        if (targetSlug) {
            query += " AND slug = $1";
            params.push(targetSlug);
        }

        const result = await globalPool.query(query, params);

        if (result.rowCount === 0) {
            console.log(targetSlug
                ? `❌ No approved org found with slug: ${targetSlug}`
                : "❌ No approved orgs found"
            );
            process.exit(1);
        }

        console.log(`\n🚀 Running migrations for ${result.rowCount} org(s)...\n`);

        const summary = [];

        for (const org of result.rows) {
            console.log(`\n── ${org.name} (${org.slug}) ──`);
            const migrationResult = await runOrgMigrations(org.db_connection_string, org.name);
            summary.push({
                org: org.name,
                slug: org.slug,
                applied: migrationResult.applied.length,
                skipped: migrationResult.skipped.length,
                errors: migrationResult.errors.length,
            });
        }

        // Print summary
        console.log("\n═══════════════════════════════════");
        console.log("  Migration Summary");
        console.log("═══════════════════════════════════");
        for (const s of summary) {
            const status = s.errors > 0 ? "⚠️" : "✅";
            console.log(`  ${status} ${s.org}: ${s.applied} applied, ${s.skipped} skipped, ${s.errors} errors`);
        }
        console.log();

    } finally {
        await globalPool.end();
    }
}

main().catch(err => {
    console.error("Fatal error:", err);
    process.exit(1);
});
