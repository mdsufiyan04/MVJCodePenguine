/**
 * backup-to-neon.cjs
 *
 * Daily backup: dump from primary Neon DB → restore to backup Neon project.
 * Schedule via cron on your server, or run manually:
 *   node scripts/backup-to-neon.cjs
 *
 * Requires:
 *   BACKUP_DATABASE_URL in .env.local  — connection string for the BACKUP Neon project
 *   DATABASE_URL                       — your current primary Neon project
 *
 * Also requires pg_dump + psql installed (comes with PostgreSQL client tools).
 */

require('dotenv').config({ path: '.env.local' });
const { execSync } = require('child_process');
const { Pool }     = require('pg');
const path         = require('path');
const fs           = require('fs');
const os           = require('os');

const PRIMARY_URL = process.env.DATABASE_URL;
const BACKUP_URL  = process.env.BACKUP_DATABASE_URL;

if (!PRIMARY_URL) { console.error('❌ DATABASE_URL not set'); process.exit(1); }
if (!BACKUP_URL)  { console.error('❌ BACKUP_DATABASE_URL not set in .env.local'); process.exit(1); }

const dumpFile = path.join(os.tmpdir(), `codepenguin_backup_${Date.now()}.sql`);

async function run() {
    console.log(`\n🔄 Starting backup — ${new Date().toISOString()}`);
    console.log(`   From: ${PRIMARY_URL.split('@')[1]?.split('/')[0] ?? 'primary'}`);
    console.log(`   To:   ${BACKUP_URL.split('@')[1]?.split('/')[0] ?? 'backup'}\n`);

    // ── Step 1: pg_dump from primary ──────────────────────────────────────────
    console.log('📤 Dumping primary DB...');
    // pg_dump on Windows doesn't find the Neon root cert; switch sslmode to require
    const dumpUrl = PRIMARY_URL.replace('sslmode=verify-full', 'sslmode=require');
    try {
        execSync(
            `pg_dump "${dumpUrl}" --no-owner --no-acl --file="${dumpFile}"`,
            { stdio: 'inherit' }
        );
        const sizeMB = (fs.statSync(dumpFile).size / 1024 / 1024).toFixed(2);
        console.log(`   ✅ Dump complete (${sizeMB} MB)\n`);
    } catch (err) {
        console.error('❌ pg_dump failed:', err.message);
        cleanup();
        process.exit(1);
    }

    // ── Step 2: Drop + recreate public schema on backup DB ───────────────────
    console.log('🗑️  Clearing backup DB...');
    const backupPool = new Pool({ connectionString: BACKUP_URL, ssl: { rejectUnauthorized: false } });
    try {
        await backupPool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
        console.log('   ✅ Backup schema cleared\n');
    } catch (err) {
        console.error('❌ Schema clear failed:', err.message);
        await backupPool.end();
        cleanup();
        process.exit(1);
    } finally {
        await backupPool.end();
    }

    // ── Step 3: Restore into backup DB ───────────────────────────────────────
    console.log('📥 Restoring into backup DB...');
    try {
        execSync(
            `psql "${BACKUP_URL}" --file="${dumpFile}" --quiet`,
            { stdio: 'inherit', env: { ...process.env, PGSSLMODE: 'require' } }
        );
        console.log('   ✅ Restore complete\n');
    } catch (err) {
        console.error('❌ psql restore failed:', err.message);
        cleanup();
        process.exit(1);
    }

    cleanup();
    console.log(`✅ Backup complete — ${new Date().toISOString()}`);
    console.log('   To switch to backup: set DATABASE_URL=BACKUP_DATABASE_URL and restart the server.\n');
}

function cleanup() {
    if (fs.existsSync(dumpFile)) {
        fs.unlinkSync(dumpFile);
    }
}

run().catch(err => {
    console.error('Fatal:', err.message);
    cleanup();
    process.exit(1);
});
