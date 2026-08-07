/**
 * fix_invitees_email_only.js
 * 
 * Migration: Make user_id nullable in assessment_invitees to support email-only invites.
 * Also adds a unique constraint on (assessment_id, email) for email-only dedup.
 * 
 * Run: node fix_invitees_email_only.js
 */

require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        // 1. Drop the existing PK constraint (assessment_id, user_id)
        await client.query(`
            ALTER TABLE assessment_invitees
            DROP CONSTRAINT IF EXISTS assessment_invitees_pkey
        `);

        // 2. Make user_id nullable
        await client.query(`
            ALTER TABLE assessment_invitees
            ALTER COLUMN user_id DROP NOT NULL
        `);

        // 3. Add a new unique index for user_id invites (where user_id is not null)
        await client.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_invitees_assessment_user
            ON assessment_invitees(assessment_id, user_id)
            WHERE user_id IS NOT NULL
        `);

        // 4. Add a unique index for email-only invites (where user_id is null)
        await client.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_invitees_assessment_email
            ON assessment_invitees(assessment_id, email)
            WHERE user_id IS NULL AND email IS NOT NULL
        `);

        // 5. Add a surrogate PK since we removed the composite PK
        // First check if id column exists
        const colCheck = await client.query(`
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'assessment_invitees' AND column_name = 'id'
        `);

        if (colCheck.rowCount === 0) {
            await client.query(`
                ALTER TABLE assessment_invitees
                ADD COLUMN id UUID DEFAULT gen_random_uuid() PRIMARY KEY
            `);
        }

        await client.query("COMMIT");
        console.log("✅ assessment_invitees updated: user_id is now nullable, email-only invites supported");
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("❌ Migration failed:", err.message);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate();
