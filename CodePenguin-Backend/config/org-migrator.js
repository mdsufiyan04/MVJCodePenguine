/**
 * org-migrator.js
 *
 * Runs incremental SQL migrations against org databases.
 * Tracks applied migrations in a `_migrations` table inside each org DB.
 *
 * Usage:
 *   - Auto: called by provisionOrgDb() after org approval
 *   - Manual CLI: node scripts/migrate-orgs.js [--org <slug>] [--all]
 *
 * Migration files must be in /migrations/ and follow the naming convention:
 *   NNN_description.sql   (e.g., 003_org_invites.sql)
 *
 * Only files >= 003 are considered org migrations.
 * File 001 = global schema, 002 = org base template (already run by provisionOrgDb).
 */

const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const MIGRATIONS_DIR = path.join(__dirname, "../migrations");

// Only org-level migrations (003+). 001 = global, 002 = base template.
const ORG_MIGRATION_PREFIX_MIN = 3;

/**
 * Get all org migration files sorted by number.
 * Returns [{ number, filename, filepath }]
 */
function getOrgMigrationFiles() {
    const files = fs.readdirSync(MIGRATIONS_DIR)
        .filter(f => f.endsWith(".sql") && /^\d{3}_/.test(f))
        .sort();

    return files
        .map(f => ({
            number: parseInt(f.substring(0, 3), 10),
            filename: f,
            filepath: path.join(MIGRATIONS_DIR, f),
        }))
        .filter(m => m.number >= ORG_MIGRATION_PREFIX_MIN);
}

/**
 * Ensure the _migrations tracking table exists in the org DB.
 */
async function ensureMigrationsTable(pool) {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS _migrations (
            id          SERIAL PRIMARY KEY,
            filename    TEXT NOT NULL UNIQUE,
            applied_at  TIMESTAMP DEFAULT now()
        )
    `);
}

/**
 * Get list of already-applied migration filenames.
 */
async function getAppliedMigrations(pool) {
    const result = await pool.query("SELECT filename FROM _migrations ORDER BY filename");
    return new Set(result.rows.map(r => r.filename));
}

/**
 * Run all pending migrations against a single org's database.
 *
 * @param {string} connectionString - Org's Neon DB connection string
 * @param {string} [orgName]        - For logging purposes
 * @returns {{ applied: string[], skipped: string[], errors: {file: string, error: string}[] }}
 */
async function runOrgMigrations(connectionString, orgName = "unknown") {
    const pool = new Pool({
        connectionString,
        ssl: { rejectUnauthorized: false },
    });

    const result = { applied: [], skipped: [], errors: [] };

    try {
        await ensureMigrationsTable(pool);
        const applied = await getAppliedMigrations(pool);
        const migrations = getOrgMigrationFiles();

        for (const migration of migrations) {
            if (applied.has(migration.filename)) {
                result.skipped.push(migration.filename);
                continue;
            }

            try {
                const sql = fs.readFileSync(migration.filepath, "utf8");
                await pool.query("BEGIN");
                await pool.query(sql);
                await pool.query(
                    "INSERT INTO _migrations (filename) VALUES ($1)",
                    [migration.filename]
                );
                await pool.query("COMMIT");
                result.applied.push(migration.filename);
                console.log(`  ✅ ${migration.filename}`);
            } catch (err) {
                await pool.query("ROLLBACK");
                result.errors.push({ file: migration.filename, error: err.message });
                console.error(`  ❌ ${migration.filename}: ${err.message}`);
                // Continue with next migration — don't halt on error
            }
        }

        if (result.applied.length === 0 && result.errors.length === 0) {
            console.log(`  ✓ All migrations already applied`);
        }
    } finally {
        await pool.end();
    }

    return result;
}

module.exports = { runOrgMigrations, getOrgMigrationFiles };
