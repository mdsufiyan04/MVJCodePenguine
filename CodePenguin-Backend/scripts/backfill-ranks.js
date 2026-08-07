/**
 * backfill-ranks.js
 *
 * One-time script: recomputes ranks for ALL assessments in ALL org databases
 * using:  1. total_score DESC   (higher score = better rank)
 *         2. submitted_at ASC   (earlier submission wins ties)
 *
 * Run from: codepenguin-backend/
 *   node scripts/backfill-ranks.js
 */
require("dotenv").config({ path: ".env.local" });
const { Pool } = require("pg");

async function backfillRanks() {
    const globalConnStr = process.env.DATABASE_URL;
    if (!globalConnStr) {
        console.error("DATABASE_URL not found in .env.local");
        process.exit(1);
    }

    const globalPool = new Pool({ connectionString: globalConnStr });

    try {
        // 1. Fetch all active org DB connection strings from the global DB
        const orgsRes = await globalPool.query(
            `SELECT id, name, slug, db_connection_string
             FROM organizations
             WHERE is_active = true
               AND db_connection_string IS NOT NULL
             ORDER BY name`
        );

        if (orgsRes.rowCount === 0) {
            console.log("No orgs with provisioned databases found.");
            return;
        }

        console.log(`Found ${orgsRes.rowCount} org(s). Processing...\n`);

        for (const org of orgsRes.rows) {
            const orgPool = new Pool({
                connectionString: org.db_connection_string,
                ssl: { rejectUnauthorized: false },
            });

            try {
                const countRes = await orgPool.query(
                    "SELECT COUNT(*) FROM assessment_results"
                );
                const total = parseInt(countRes.rows[0].count);
                console.log(`[${org.slug || org.name}] ${total} result rows found...`);

                if (total === 0) {
                    console.log(`[${org.slug}] Nothing to update.\n`);
                    continue;
                }

                const result = await orgPool.query(`
                    UPDATE assessment_results ar
                    SET rank = ranked.new_rank
                    FROM (
                        SELECT
                            assessment_id,
                            student_id,
                            ROW_NUMBER() OVER (
                                PARTITION BY assessment_id
                                ORDER BY total_score  DESC,
                                         submitted_at ASC NULLS LAST
                            ) AS new_rank
                        FROM assessment_results
                    ) ranked
                    WHERE ar.assessment_id = ranked.assessment_id
                      AND ar.student_id    = ranked.student_id
                `);

                console.log(`[${org.slug || org.name}] ✅ Updated ${result.rowCount} rank(s)\n`);
            } catch (err) {
                console.error(`[${org.slug || org.name}] ❌ Error: ${err.message}\n`);
            } finally {
                await orgPool.end();
            }
        }

        console.log("Done! Rank formula: higher score → earlier submission time (tiebreaker)");
    } finally {
        await globalPool.end();
    }
}

backfillRanks();
