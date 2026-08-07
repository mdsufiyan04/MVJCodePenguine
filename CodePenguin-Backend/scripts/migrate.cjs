/**
 * migrate.cjs  —  Smart idempotent migration runner
 *
 * Usage:
 *   node scripts/migrate.cjs                    # apply all pending migrations
 *   node scripts/migrate.cjs --dry-run          # show pending only, don't apply
 *   node scripts/migrate.cjs --backfill         # stamp all existing files as applied WITHOUT running them
 *                                               # use once on DBs that were migrated manually
 */
"use strict";

require("dotenv").config({ path: ".env.local" });
const fs   = require("fs");
const path = require("path");
const { Pool } = require("pg");

// ── Config ──────────────────────────────────────────────────────────────────
const DATABASE_URL = process.env.DATABASE_URL;
const DRY_RUN      = process.argv.includes("--dry-run");
const BACKFILL     = process.argv.includes("--backfill");
const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");

if (!DATABASE_URL) {
    console.error("❌  DATABASE_URL is not set.");
    process.exit(1);
}

const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
});

// ── Bootstrap: ensure tracking table exists ──────────────────────────────────
async function ensureTrackingTable(client) {
    await client.query(`
        CREATE TABLE IF NOT EXISTS _global_migrations (
            id          SERIAL PRIMARY KEY,
            filename    TEXT UNIQUE NOT NULL,
            applied_at  TIMESTAMP DEFAULT now()
        )
    `);
}

// ── Get already-applied migrations ──────────────────────────────────────────
async function getApplied(client) {
    const res = await client.query(`SELECT filename FROM _global_migrations ORDER BY applied_at`);
    return new Set(res.rows.map(r => r.filename));
}

// ── Read all migration files in order ────────────────────────────────────────
function getPendingFiles(applied) {
    const all = fs.readdirSync(MIGRATIONS_DIR)
        .filter(f => f.endsWith(".sql"))
        .sort();                          // lexicographic = "001_..." before "002_..."
    return all.filter(f => !applied.has(f));
}

// ── Run one migration in a savepoint ─────────────────────────────────────────
async function applyMigration(client, filename) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), "utf8");
    await client.query("BEGIN");
    try {
        await client.query(sql);
        await client.query(
            `INSERT INTO _global_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING`,
            [filename]
        );
        await client.query("COMMIT");
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    }
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
    const label = DATABASE_URL.match(/@([^/]+)/)?.[1] || "unknown host";
    console.log(`\nMigration runner`);
    console.log(`DB: ${label}`);
    const modeLabel = BACKFILL ? "BACKFILL (stamp as applied, no SQL runs)"
                    : DRY_RUN  ? "DRY RUN (no changes)"
                    : "APPLY";
    console.log(`Mode: ${modeLabel}`);
    console.log("─".repeat(60));

    const client = await pool.connect();
    try {
        await ensureTrackingTable(client);
        const applied  = await getApplied(client);
        const pending  = getPendingFiles(applied);

        console.log(`Applied : ${applied.size} migration(s)`);
        console.log(`Pending : ${pending.length} migration(s)`);

        if (pending.length === 0) {
            console.log("\n✅  All migrations already applied. Nothing to do.");
            return;
        }

        console.log("\nPending migrations:");
        pending.forEach(f => console.log(`  • ${f}`));

        if (DRY_RUN) {
            console.log("\n⚠️   DRY RUN — no changes applied.");
            return;
        }

        // ── Backfill mode: stamp without running SQL ──────────────────────────
        if (BACKFILL) {
            console.log("\n⚑  BACKFILL — stamping as applied (no SQL executed)...");
            for (const file of pending) {
                await client.query(
                    `INSERT INTO _global_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING`,
                    [file]
                );
                console.log(`   ✅ stamped: ${file}`);
            }
            console.log(`\n✅  Backfilled ${pending.length} migration(s).`);
            return;
        }

        console.log();
        let ok = 0;
        for (const file of pending) {
            process.stdout.write(`  ➤  ${file} ... `);
            try {
                await applyMigration(client, file);
                console.log("✅");
                ok++;
            } catch (err) {
                console.log(`❌\n     Error: ${err.message}`);
                console.error("\nAborting — fix the failing migration and re-run.");
                process.exit(1);
            }
        }

        console.log(`\n✅  Applied ${ok} migration(s) successfully.`);

    } finally {
        client.release();
        await pool.end();
    }
}

main().catch(err => {
    console.error("Fatal:", err.message);
    process.exit(1);
});
