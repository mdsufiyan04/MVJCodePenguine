/**
 * Add missing unique constraints to org databases.
 * Run: node scripts/fix_constraints.js
 */
require('dotenv').config({ path: '.env.test' });

const { Pool } = require('pg');

async function main() {
    const globalPool = new Pool({ connectionString: process.env.DATABASE_URL });

    try {
        const orgs = await globalPool.query(
            "SELECT slug, db_connection_string FROM organizations WHERE is_approved = true AND db_connection_string IS NOT NULL"
        );

        console.log(`Found ${orgs.rowCount} org(s)`);

        for (const org of orgs.rows) {
            console.log(`\n--- Processing org: ${org.slug} ---`);
            const orgPool = new Pool({ connectionString: org.db_connection_string });

            try {
                // Check existing unique constraints on submissions
                const check = await orgPool.query(`
                    SELECT conname FROM pg_constraint 
                    WHERE conrelid = 'submissions'::regclass 
                    AND contype = 'u'
                `);
                console.log("Existing unique constraints:", check.rows.map(r => r.conname));

                // submissions(assessment_id, question_id, student_id)
                await orgPool.query(`
                    ALTER TABLE submissions 
                    DROP CONSTRAINT IF EXISTS submissions_assessment_id_question_id_student_id_key
                `);
                await orgPool.query(`
                    ALTER TABLE submissions 
                    ADD CONSTRAINT submissions_assessment_id_question_id_student_id_key 
                    UNIQUE (assessment_id, question_id, student_id)
                `);
                console.log("  submissions constraint ensured");

                // assessment_results(assessment_id, student_id)
                await orgPool.query(`
                    ALTER TABLE assessment_results 
                    DROP CONSTRAINT IF EXISTS assessment_results_assessment_id_student_id_key
                `);
                await orgPool.query(`
                    ALTER TABLE assessment_results 
                    ADD CONSTRAINT assessment_results_assessment_id_student_id_key 
                    UNIQUE (assessment_id, student_id)
                `);
                console.log("  assessment_results constraint ensured");

                // assessment_code_drafts(assessment_id, question_id, student_id)
                const draftsCheck = await orgPool.query("SELECT to_regclass('assessment_code_drafts') AS tbl");
                if (draftsCheck.rows[0].tbl) {
                    await orgPool.query(`
                        ALTER TABLE assessment_code_drafts 
                        DROP CONSTRAINT IF EXISTS assessment_code_drafts_assessment_id_question_id_student_id_key
                    `);
                    await orgPool.query(`
                        ALTER TABLE assessment_code_drafts 
                        ADD CONSTRAINT assessment_code_drafts_assessment_id_question_id_student_id_key 
                        UNIQUE (assessment_id, question_id, student_id)
                    `);
                    console.log("  assessment_code_drafts constraint ensured");
                }

                // assessment_heartbeats(assessment_id, student_id)
                const hbCheck = await orgPool.query("SELECT to_regclass('assessment_heartbeats') AS tbl");
                if (hbCheck.rows[0].tbl) {
                    await orgPool.query(`
                        ALTER TABLE assessment_heartbeats 
                        DROP CONSTRAINT IF EXISTS assessment_heartbeats_assessment_id_student_id_key
                    `);
                    await orgPool.query(`
                        ALTER TABLE assessment_heartbeats 
                        ADD CONSTRAINT assessment_heartbeats_assessment_id_student_id_key 
                        UNIQUE (assessment_id, student_id)
                    `);
                    console.log("  assessment_heartbeats constraint ensured");
                }

                console.log(`✅ ${org.slug} done`);

            } catch (err) {
                console.error(`❌ Error for ${org.slug}:`, err.message);
            } finally {
                await orgPool.end();
            }
        }
    } finally {
        await globalPool.end();
    }
}

main().catch(e => { console.error(e); process.exit(1); });
