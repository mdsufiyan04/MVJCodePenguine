/**
 * recalc_results.js
 * Grades MCQ submissions and prints correct scores per student per assessment.
 * Looks up student names from both org invitees AND the global users table.
 *
 * Usage:
 *   node scripts/recalc_results.js                        # all submitted assessments
 *   node scripts/recalc_results.js <id1> <id2> ...        # specific assessment IDs
 *
 * Env vars (optional — falls back to hardcoded dev URLs):
 *   ORG_DB_URL     org database connection string
 *   GLOBAL_DB_URL  global database connection string
 */

const { Client } = require("pg");

const ORG_DB_URL =
    process.env.ORG_DB_URL ||
    "postgresql://neondb_owner:npg_ZpHX5rQvn7bN@ep-withered-sunset-a1n0z4pu.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";

const GLOBAL_DB_URL =
    process.env.GLOBAL_DB_URL ||
    "postgresql://neondb_owner:npg_ny6dDP5IwqLx@ep-twilight-union-a1qsm0ot-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";

// IDs from CLI args, or empty → fetch all submitted assessments from DB
const CLI_IDS = process.argv.slice(2).filter(id => id.trim().length > 0);

// Add assessment IDs here to recalculate specific assessments:
const ASSESSMENT_IDS = CLI_IDS.length > 0 ? CLI_IDS : [
    // "paste-assessment-id-here",
];


const SEP  = "=".repeat(72);
const DASH = "-".repeat(72);

async function main() {
    const org    = new Client({ connectionString: ORG_DB_URL });
    const global = new Client({ connectionString: GLOBAL_DB_URL });

    await org.connect();
    await global.connect();
    console.log("Connected to both DBs\n");

    for (const assessmentId of ASSESSMENT_IDS) {
        console.log(SEP);
        console.log("Assessment: " + assessmentId);
        console.log(DASH);

        // Assessment title + max possible score
        const metaRes = await org.query(
            `SELECT a.title,
                    COALESCE(SUM(COALESCE(aq.marks, q.default_marks)), 0) AS max_possible
             FROM assessments a
             LEFT JOIN assessment_questions aq ON aq.assessment_id = a.id
             LEFT JOIN questions q ON q.id = aq.question_id
             WHERE a.id = $1
             GROUP BY a.title`,
            [assessmentId]
        );

        if (metaRes.rowCount === 0) {
            console.log("  Assessment not found - skipping\n");
            continue;
        }

        const { title, max_possible } = metaRes.rows[0];
        console.log("Title     : " + title);
        console.log("Max Score : " + max_possible);
        console.log();

        // Distinct students with submissions
        const studentsRes = await org.query(
            `SELECT DISTINCT student_id FROM submissions WHERE assessment_id = $1`,
            [assessmentId]
        );

        if (studentsRes.rowCount === 0) {
            console.log("  No submissions found\n");
            continue;
        }

        // Batch fetch global user names for all student IDs
        const studentIds = studentsRes.rows.map(r => r.student_id);
        const placeholders = studentIds.map((_, i) => "$" + (i + 1)).join(", ");
        const globalUsersRes = await global.query(
            `SELECT id, name, email FROM users WHERE id IN (${placeholders})`,
            studentIds
        );
        const globalUsers = {};
        for (const u of globalUsersRes.rows) {
            globalUsers[u.id] = { name: u.name, email: u.email };
        }

        for (const { student_id } of studentsRes.rows) {
            // Name/email: org invitee first, then global user fallback
            const inviteeRes = await org.query(
                `SELECT full_name, email FROM assessment_invitees
                 WHERE assessment_id = $1 AND user_id = $2`,
                [assessmentId, student_id]
            );
            const invitee = inviteeRes.rows[0] || {};
            const gu      = globalUsers[student_id] || {};

            const name  = invitee.full_name || gu.name  || "(unknown)";
            const email = invitee.email     || gu.email || student_id;

            // All submissions for this student
            const submRes = await org.query(
                `SELECT s.id, s.question_id, s.answer, s.score AS stored_score,
                        COALESCE(aq.marks, q.default_marks) AS marks,
                        aq.negative_marking_enabled, aq.negative_marking_type,
                        aq.negative_value, aq.partial_marking,
                        q.type AS q_type
                 FROM submissions s
                 JOIN assessment_questions aq
                      ON aq.assessment_id = s.assessment_id AND aq.question_id = s.question_id
                 JOIN questions q ON q.id = s.question_id
                 WHERE s.assessment_id = $1 AND s.student_id = $2`,
                [assessmentId, student_id]
            );

            let totalScore = 0;
            let maxScore   = 0;
            let correct    = 0;
            let wrong      = 0;
            let unanswered = 0;

            for (const sub of submRes.rows) {
                const marks = parseFloat(sub.marks) || 0;
                maxScore += marks;

                if (sub.q_type === "mcq") {
                    let selectedIds = [];
                    let ans = sub.answer;
                    if (typeof ans === "string") {
                        try { ans = JSON.parse(ans); } catch (_) { ans = null; }
                    }
                    if (Array.isArray(ans)) {
                        selectedIds = ans;
                    } else if (ans && typeof ans === "object") {
                        selectedIds = ans.selected_options || ans.selectedOptions || [];
                    }

                    if (selectedIds.length === 0) {
                        unanswered++;
                        continue;
                    }

                    const correctRes = await org.query(
                        `SELECT id FROM question_mcq_options
                         WHERE question_id = $1 AND is_correct = true
                         ORDER BY display_order`,
                        [sub.question_id]
                    );
                    const correctIds = correctRes.rows.map(r => r.id);

                    const isCorrect =
                        correctIds.length === selectedIds.length &&
                        correctIds.every(id => selectedIds.includes(id));

                    if (isCorrect) {
                        totalScore += marks;
                        correct++;
                    } else if (sub.partial_marking) {
                        const partialCorrect = selectedIds.filter(id => correctIds.includes(id));
                        const partialScore   = (partialCorrect.length / correctIds.length) * marks;
                        totalScore += partialScore;
                        if (partialScore > 0) correct += partialCorrect.length / correctIds.length;
                        else wrong++;
                    } else {
                        if (sub.negative_marking_enabled && selectedIds.length > 0) {
                            if (sub.negative_marking_type === "fixed") {
                                totalScore -= parseFloat(sub.negative_value) || 0;
                            } else if (sub.negative_marking_type === "percentage") {
                                totalScore -= marks * ((parseFloat(sub.negative_value) || 0) / 100);
                            }
                        }
                        wrong++;
                    }
                } else {
                    totalScore += parseFloat(sub.stored_score) || 0;
                }
            }

            const percentage = maxScore > 0 ? ((totalScore / maxScore) * 100).toFixed(2) : "0.00";

            console.log("  Student    : " + name + " <" + email + ">");
            console.log("  Score      : " + totalScore.toFixed(2) + " / " + maxScore.toFixed(2));
            console.log("  Percentage : " + percentage + "%");
            console.log("  Correct    : " + correct + "  | Wrong: " + wrong + "  | Unanswered: " + unanswered);
            console.log();
        }
    }

    await org.end();
    await global.end();
    console.log(SEP);
    console.log("Done.");
}

main().catch(e => {
    console.error("Fatal:", e.message);
    process.exit(1);
});
