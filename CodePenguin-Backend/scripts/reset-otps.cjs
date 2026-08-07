/**
 * reset-otps.cjs
 * Run from CodePenguin-Backend directory:
 *   node scripts/reset-otps.cjs
 */

const { Pool } = require('pg');
require('dotenv').config({ path: '.env.local' });

const MAIN_DB_URL = process.env.DATABASE_URL;

const EMAILS = [
  // Original
  '1mj22cs065@mvjce.edu.in',
  '1mj90cs001@mvjce.edu.in',
  '1mj90cs002@mvjce.edu.in',
  '1mj90cs003@mvjce.edu.in',
  '1mj90cs004@mvjce.edu.in',
  '1mj90cs005@mvjce.edu.in',
  // Phase 4 — Class students
  '1mj50cs001@mvjce.edu.in',
  '1mj50cs002@mvjce.edu.in',
  '1mj50cs003@mvjce.edu.in',
  '1mj50cs004@mvjce.edu.in',
  '1mj50cs005@mvjce.edu.in',
  // Phase 4 — Elective students
  '1mj60cs001@mvjce.edu.in',
  '1mj60cs002@mvjce.edu.in',
  '1mj60cs003@mvjce.edu.in',
  '1mj60cs004@mvjce.edu.in',
  '1mj60cs005@mvjce.edu.in',
  // Phase 4 — Individual email invitees (old)
  '1mj70cs001@mvjce.edu.in',
  '1mj10cs001@mvjce.edu.in',
  '1mj11cs001@mvjce.edu.in',
  '1mj12cs001@mvjce.edu.in',
  // Phase 4 — Individual invitees complete-profile flow (Assessment D)
  '1mj80cs001@mvjce.edu.in',
  '1mj80cs002@mvjce.edu.in',
  '1mj80cs003@mvjce.edu.in',
  '1mj80cs004@mvjce.edu.in',
  '1mj80cs005@mvjce.edu.in',
];

const OTPS = {
  // Super admin
  '1mj22cs065@mvjce.edu.in': '123456',
  // All students
  '1mj90cs001@mvjce.edu.in': '654321',
  '1mj90cs002@mvjce.edu.in': '654321',
  '1mj90cs003@mvjce.edu.in': '654321',
  '1mj90cs004@mvjce.edu.in': '654321',
  '1mj90cs005@mvjce.edu.in': '654321',
  '1mj50cs001@mvjce.edu.in': '654321',
  '1mj50cs002@mvjce.edu.in': '654321',
  '1mj50cs003@mvjce.edu.in': '654321',
  '1mj50cs004@mvjce.edu.in': '654321',
  '1mj50cs005@mvjce.edu.in': '654321',
  '1mj60cs001@mvjce.edu.in': '654321',
  '1mj60cs002@mvjce.edu.in': '654321',
  '1mj60cs003@mvjce.edu.in': '654321',
  '1mj60cs004@mvjce.edu.in': '654321',
  '1mj60cs005@mvjce.edu.in': '654321',
  '1mj70cs001@mvjce.edu.in': '654321',
  '1mj10cs001@mvjce.edu.in': '654321',
  '1mj11cs001@mvjce.edu.in': '654321',
  '1mj12cs001@mvjce.edu.in': '654321',
  // Assessment D — complete-profile flow invitees
  '1mj80cs001@mvjce.edu.in': '654321',
  '1mj80cs002@mvjce.edu.in': '654321',
  '1mj80cs003@mvjce.edu.in': '654321',
  '1mj80cs004@mvjce.edu.in': '654321',
  '1mj80cs005@mvjce.edu.in': '654321',
};


async function getOrgDbUrl(mainPool) {
  // Try common column names for the org DB connection string
  const candidates = [
    'db_connection_string', 'db_url', 'database_url', 'connection_string'
  ];
  const res = await mainPool.query(
    `SELECT * FROM organizations WHERE slug = $1 LIMIT 1`, ['mvjce']
  );
  if (res.rowCount === 0) throw new Error('MVJCE org not found in organizations table');
  const row = res.rows[0];
  for (const col of candidates) {
    if (row[col]) {
      console.log(`  Using column: ${col}`);
      return row[col];
    }
  }
  console.log('  Available columns:', Object.keys(row).join(', '));
  throw new Error('Could not find DB URL column — see available columns above');
}

async function resetOtps() {
  console.log('\n🔌 Connecting to main (global) DB...');
  const pool = new Pool({ connectionString: MAIN_DB_URL });

  try {
    const emailPlaceholders = EMAILS.map((_, i) => `$${i + 1}`).join(', ');
    const deleted = await pool.query(
      `DELETE FROM otp_verification WHERE email IN (${emailPlaceholders}) RETURNING email`,
      EMAILS
    );
    console.log(`🗑️  Deleted ${deleted.rowCount} old OTP row(s)`);

    const expiresAt = new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(); // 1 day max

    for (const email of EMAILS) {
      await pool.query(
        `INSERT INTO otp_verification (email, otp, expires_at, is_used, attempt_count)
         VALUES ($1, $2, $3, false, 0)`,
        [email, OTPS[email], expiresAt]
      );
    }

    console.log(`\n✅ ${EMAILS.length} OTPs reset in main DB:`);
    EMAILS.forEach(e => console.log(`   ${e} → ${OTPS[e]}`));
    console.log('\n🏃 Ready! Run:\n   npx playwright test tests/e2e/phase3/mvjce-browser-flow.spec.js --headed\n');
  } finally {
    await pool.end();
  }
}

resetOtps().catch(err => {
  console.error('\n❌ Reset failed:', err.message);
  process.exit(1);
});
