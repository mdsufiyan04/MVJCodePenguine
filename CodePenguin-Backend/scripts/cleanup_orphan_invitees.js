const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env.test') });
const { Pool } = require('pg');

const globalPool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
    // Get MVJCE org DB URL
    const org = await globalPool.query(
        `SELECT db_connection_string, name FROM organizations WHERE slug = $1 LIMIT 1`,
        ['mvjce']
    );
    if (org.rowCount === 0) { console.log('Org not found'); process.exit(1); }
    console.log('Org:', org.rows[0].name);

    const orgPool = new Pool({ connectionString: org.rows[0].db_connection_string, ssl: { rejectUnauthorized: false } });

    // Show orphaned rows
    const orphans = await orgPool.query(`SELECT id, user_id, assessment_id FROM assessment_invitees WHERE email IS NULL`);
    console.log('Orphaned rows with NULL email:', orphans.rowCount);
    for (const r of orphans.rows) {
        console.log(' -', 'invitee_id:', r.id, '| user_id:', r.user_id);
    }

    if (orphans.rowCount === 0) {
        console.log('Nothing to delete. Safe to run migration 035!');
    } else {
        // Delete orphaned rows
        const result = await orgPool.query(`DELETE FROM assessment_invitees WHERE email IS NULL RETURNING id`);
        console.log('Deleted', result.rowCount, 'orphaned rows (user_id had no match in global users table).');

        // Verify
        const check = await orgPool.query(`SELECT COUNT(*) FROM assessment_invitees WHERE email IS NULL`);
        console.log('Remaining NULL email rows:', check.rows[0].count);
        if (parseInt(check.rows[0].count) === 0) {
            console.log('Safe to run migration 035 now!');
        }
    }

    await orgPool.end();
    await globalPool.end();
}

main().catch(e => { console.error('Error:', e.message); process.exit(1); });
