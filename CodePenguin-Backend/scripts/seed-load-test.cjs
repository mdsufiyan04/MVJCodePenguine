/**
 * seed-load-test.cjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Creates 95 fresh load-test student accounts in a NEW elective and seeds:
 *
 *   A. Assessment #1 — ACTIVE  (back-and-forth ALLOWED)
 *   B. Assessment #2 — ACTIVE  (back-and-forth DISABLED)
 *   C. Assessment #3 — FUTURE  (start_time = 1 hour from now → should 400)
 *   D. Assessment #4 — EXPIRED (end_time   = 1 hour ago    → should 400)
 *
 * All 4 are assigned to the same elective so the 95 students are invitees.
 *
 * Run from CodePenguin-Backend directory:
 *   node scripts/seed-load-test.cjs
 *
 * Output:
 *   CodePenguin-Frontend/tests/load/load-test-config.json
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const { Pool }  = require('pg');
const jwt       = require('jsonwebtoken');
const https     = require('https');
const http      = require('http');
const path      = require('path');
const fs        = require('fs');
require('dotenv').config({ path: '.env.local' });

// ── Config ────────────────────────────────────────────────────────────────────
const MAIN_DB_URL  = process.env.DATABASE_URL;
const JWT_SECRET   = process.env.JWT_SECRET;
const JWT_EXPIRY   = '7d';

const API_BASE     = 'https://beta-api.codepenguin.tech';
const ORG_SLUG     = 'mvjce';

const STUDENT_COUNT = 95;
const EMAIL_PREFIX  = 'lt';               // lt001@mvjce.edu.in
const EMAIL_DOMAIN  = 'mvjce.edu.in';

const OUTPUT_DIR    = path.join(__dirname, '../../CodePenguin-Frontend/tests/load');
const OUTPUT_FILE   = path.join(OUTPUT_DIR, 'load-test-config.json');

const PH4_STATE_FILE = path.join(
  __dirname, '../../CodePenguin-Frontend/tests/e2e/phase4/.phase4-state.json'
);

// ── Helpers ───────────────────────────────────────────────────────────────────
function pad(n)          { return String(n).padStart(3, '0'); }
function studentEmail(i) { return `${EMAIL_PREFIX}${pad(i)}@${EMAIL_DOMAIN}`; }
function studentName(i)  { return `LoadTest Student ${pad(i)}`; }
function studentUsn(i)   { return `1MJLT${pad(i)}`; }

/** ISO string offset by ±minutes from now */
function isoOffset(minutes) {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

function apiFetch(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const url  = new URL(`${API_BASE}${urlPath}`);
    const mod  = url.protocol === 'https:' ? https : http;
    const data = body ? JSON.stringify(body) : null;

    const options = {
      hostname: url.hostname,
      port:     url.port || (url.protocol === 'https:' ? 443 : 80),
      path:     url.pathname + url.search,
      method,
      headers: {
        'Content-Type':  'application/json',
        'x-org-slug':    ORG_SLUG,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...(data  ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    };

    const req = mod.request(options, (res) => {
      let raw = '';
      res.on('data', c => { raw += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, body: raw }); }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const apiPost  = (p, b, t) => apiFetch('POST',  p, b, t);
const apiGet   = (p,    t) => apiFetch('GET',   p, null, t);
const apiPatch = (p, b, t) => apiFetch('PATCH', p, b, t);

// ── 10 MCQs (correct = option A) ──────────────────────────────────────────────
const QUESTIONS_CSV = [
  'title,topic,difficulty,marks,option_a,option_b,option_c,option_d,correct_answer,explanation',
  '"What does CPU stand for?",Computer Basics,easy,1,"Central Processing Unit","Central Power Unit","Control Processing Unit","Computer Power Unit",A,"CPU = Central Processing Unit"',
  '"Which layer handles IP addressing in OSI?",Networking,medium,1,"Network","Data Link","Transport","Physical",A,"Network layer handles IP"',
  '"O(log n) is the time complexity of?",Algorithms,medium,1,"Binary Search","Linear Search","Bubble Sort","DFS",A,"Binary Search is O(log n)"',
  '"What does RAM stand for?",Hardware,easy,1,"Random Access Memory","Read Access Memory","Random Area Memory","Read Area Memory",A,"RAM = Random Access Memory"',
  '"Which HTML tag is used for a hyperlink?",Web,easy,1,"a","div","span","p",A,"<a> tag is the anchor/hyperlink"',
  '"Git command to stage all changes?",DevOps,easy,1,"git add .","git commit","git push","git pull",A,"git add . stages all changes"',
  '"Which protocol transfers web pages?",Networking,easy,1,"HTTP","FTP","SMTP","SSH",A,"HTTP transfers web pages"',
  '"What is the result of 2^8?",Math,easy,1,"256","128","512","64",A,"2^8 = 256"',
  '"Which data structure uses LIFO?",Data Structures,easy,1,"Stack","Queue","Linked List","Tree",A,"Stack uses Last In First Out"',
  '"CSS stands for?",Web,easy,1,"Cascading Style Sheets","Computer Style Sheets","Creative Style Sheets","Colorful Style Sheets",A,"CSS = Cascading Style Sheets"',
].join('\n');

const CORRECT_ANSWERS = {
  'What does CPU stand for?':                'Central Processing Unit',
  'Which layer handles IP addressing in OSI?':'Network',
  'O(log n) is the time complexity of?':     'Binary Search',
  'What does RAM stand for?':                'Random Access Memory',
  'Which HTML tag is used for a hyperlink?': 'a',
  'Git command to stage all changes?':       'git add .',
  'Which protocol transfers web pages?':     'HTTP',
  'What is the result of 2^8?':              '256',
  'Which data structure uses LIFO?':         'Stack',
  'CSS stands for?':                         'Cascading Style Sheets',
};

// ── Upload questions and return IDs ──────────────────────────────────────────
async function uploadQuestions(SA_TOKEN) {
  const boundary = '----LTBoundary' + Date.now();
  const csvBuf   = Buffer.from(QUESTIONS_CSV);
  const mpBody   = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="lt-questions.csv"\r\nContent-Type: text/csv\r\n\r\n`),
    csvBuf,
    Buffer.from(`\r\n--${boundary}--`),
  ]);

  const res = await new Promise((resolve, reject) => {
    const url = new URL(`${API_BASE}/api/org/questions/bulk-upload`);
    const req = https.request({
      hostname: url.hostname, port: 443, path: url.pathname, method: 'POST',
      headers: {
        'Authorization': `Bearer ${SA_TOKEN}`,
        'x-org-slug':    ORG_SLUG,
        'Content-Type':  `multipart/form-data; boundary=${boundary}`,
        'Content-Length': mpBody.length,
      },
    }, (r) => {
      let raw = ''; r.on('data', c => { raw += c; });
      r.on('end', () => {
        try { resolve({ status: r.statusCode, body: JSON.parse(raw) }); }
        catch { resolve({ status: r.statusCode, body: raw }); }
      });
    });
    req.on('error', reject);
    req.write(mpBody);
    req.end();
  });

  const ids = (res.body.data?.results || [])
    .filter(r => r.status === 'success')
    .map(r => r.question_id);
  if (ids.length < 10) throw new Error(`Only ${ids.length}/10 questions uploaded`);
  return ids;
}

// ── Create one assessment + link questions + assign to elective ───────────────
async function createAssessment(SA_TOKEN, electiveId, questionIds, opts) {
  const { title, startTime, endTime, allowBackForth } = opts;

  const aRes = await apiPost('/api/org/assessments', {
    title,
    duration_minutes: 30,
    start_time:       startTime  || null,
    end_time:         endTime    || null,
    allow_back_and_forth: !!allowBackForth,
    shuffle_questions: true,
    shuffle_options:   true,
    status: 'active',
    sections: [{ title: 'Section 1', description: '', display_order: 0 }],
  }, SA_TOKEN);

  if (!aRes.body?.assessment?.id) {
    throw new Error(`Create assessment "${title}" failed [${aRes.status}]: ${JSON.stringify(aRes.body)}`);
  }
  const assessmentId = aRes.body.assessment.id;

  // Link questions
  const qRes = await apiPost(`/api/org/assessments/${assessmentId}/questions`, {
    questions: questionIds.map((qId, i) => ({
      question_id: qId, section_index: 0, order: i + 1, marks: 1,
    })),
  }, SA_TOKEN);
  if (qRes.status !== 200 && qRes.status !== 201) {
    throw new Error(`Link questions to "${title}" failed [${qRes.status}]`);
  }

  // Assign to elective
  const eRes = await apiPost(`/api/org/electives/${electiveId}/assessments`, {
    assessment_id: assessmentId,
  }, SA_TOKEN);
  if (eRes.status !== 200 && eRes.status !== 201) {
    console.warn(`  ⚠️  elective/assessment assign returned ${eRes.status} — continuing`);
  }

  // Publish (activate)
  const pubRes = await apiPatch(`/api/org/assessments/${assessmentId}/publish`, {}, SA_TOKEN);
  if (pubRes.status !== 200) {
    console.warn(`  ⚠️  Publish "${title}" returned ${pubRes.status} — continuing`);
  }

  return assessmentId;
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  if (!MAIN_DB_URL)  throw new Error('DATABASE_URL not set in .env.local');
  if (!JWT_SECRET)   throw new Error('JWT_SECRET not set in .env.local');
  if (!fs.existsSync(PH4_STATE_FILE)) {
    throw new Error(`Phase4 state not found at ${PH4_STATE_FILE}. Run phase4 tests first.`);
  }

  const ph4State = JSON.parse(fs.readFileSync(PH4_STATE_FILE, 'utf8'));
  const SA_TOKEN = ph4State.saAuth?.token;
  const ORG_ID   = ph4State.orgId || 'be5918f6-528c-4b4f-8868-344a8dce980f';
  if (!SA_TOKEN) throw new Error('SA token not found in phase4 state.');

  console.log('\n══════════════════════════════════════════════════════════════');
  console.log('  CodePenguin Load-Test Seeder — 95 Elective Students + 4 Assessments');
  console.log('══════════════════════════════════════════════════════════════\n');

  // ── Step 1: Create 95 student accounts in global DB ──────────────────────
  console.log(`\n👤 Step 1/7 — Creating ${STUDENT_COUNT} student accounts...`);
  const globalPool = new Pool({ connectionString: MAIN_DB_URL, ssl: { rejectUnauthorized: false } });
  const students = [];

  for (let i = 1; i <= STUDENT_COUNT; i++) {
    const email = studentEmail(i);
    const name  = studentName(i);
    const usn   = studentUsn(i);

    const existing = await globalPool.query(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [email]
    );

    let userId;
    if (existing.rowCount > 0) {
      userId = existing.rows[0].id;
      await globalPool.query(
        `UPDATE users SET name=$2, usn=$3, last_login_at=now() WHERE id=$1`,
        [userId, name, usn]
      );
    } else {
      const ins = await globalPool.query(
        `INSERT INTO users (email, name, usn, last_login_at) VALUES ($1,$2,$3,now()) RETURNING id`,
        [email, name, usn]
      );
      userId = ins.rows[0].id;
    }

    students.push({ id: userId, email, name, usn });
    if (i % 10 === 0) process.stdout.write(`  created ${i}/${STUDENT_COUNT}\r`);
  }
  console.log(`  ✅ ${STUDENT_COUNT} users upserted                     `);

  // ── Step 2: Enroll all in org ─────────────────────────────────────────────
  console.log(`\n🏢 Step 2/7 — Enrolling in org (${ORG_ID})...`);
  for (const s of students) {
    await globalPool.query(
      `INSERT INTO organization_members (user_id, organization_id, role, is_active)
       VALUES ($1,$2,'student',true)
       ON CONFLICT (user_id, organization_id) DO UPDATE SET role='student', is_active=true`,
      [s.id, ORG_ID]
    );
  }
  console.log(`  ✅ All ${STUDENT_COUNT} enrolled as student in org`);

  await globalPool.end();

  // ── Step 3: Pre-generate JWTs ─────────────────────────────────────────────
  console.log(`\n🎫 Step 3/7 — Pre-generating JWTs (7-day expiry)...`);
  const tokens = students.map(s =>
    jwt.sign(
      { uid: s.id, email: s.email, isPlatformAdmin: false, orgId: ORG_ID, role: 'student' },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRY }
    )
  );
  console.log(`  ✅ ${tokens.length} tokens generated`);

  // ── Step 4: Get dept + create elective ───────────────────────────────────
  console.log(`\n📚 Step 4/7 — Creating new elective...`);
  const deptRes = await apiGet('/api/departments', SA_TOKEN);
  const depts   = deptRes.body.departments || deptRes.body || [];
  const dept    = depts[0];
  const deptCode = dept?.code || 'CSE';
  console.log(`  Using dept_code: ${deptCode}`);

  const electiveRes = await apiPost('/api/org/electives', {
    name:    `LT Elective ${Date.now()}`,
    code:    `LT-${Date.now().toString().slice(-5)}`,
    dept_id: dept?.id || null,
  }, SA_TOKEN);

  if (!electiveRes.body?.elective?.id) {
    console.log('  Elective response:', JSON.stringify(electiveRes.body).slice(0, 300));
    throw new Error(`Failed to create elective [${electiveRes.status}]`);
  }
  const electiveId = electiveRes.body.elective.id;
  console.log(`  ✅ Elective created: ${electiveId}`);

  // ── Step 5: Bulk-add 95 students to elective ──────────────────────────────
  // NOTE: bulkAddStudents controller expects JSON { students: [...] }, NOT CSV.
  console.log(`\n👥 Step 5/7 — Bulk-adding ${STUDENT_COUNT} students to elective...`);
  const BATCH = 20;
  let addedCount = 0;
  let failedCount = 0;

  for (let s = 0; s < students.length; s += BATCH) {
    const batch = students.slice(s, s + BATCH);
    const payload = batch.map(st => ({
      usn:       st.usn,
      full_name: st.name,
      email:     st.email,
      dept_code: deptCode,
    }));

    const MAX_RETRIES = 3;
    let bulkRes;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      bulkRes = await apiPost(`/api/org/electives/${electiveId}/students/bulk`, {
        students: payload,
      }, SA_TOKEN);
      if (bulkRes.status !== 502) break;
      console.warn(`\n  ⚠️  Batch got 502 (server restarting?) — retrying in 5s (attempt ${attempt}/${MAX_RETRIES})...`);
      await new Promise(r => setTimeout(r, 5000));
    }

    if (bulkRes.status !== 200 && bulkRes.status !== 201) {
      console.error(`\n  ❌ Batch ${s+1}–${s+batch.length} FAILED [${bulkRes.status}]: ${JSON.stringify(bulkRes.body).slice(0, 300)}`);
      failedCount += batch.length;
    } else {
      addedCount += bulkRes.body?.results?.success ?? batch.length;
      failedCount += bulkRes.body?.results?.failed ?? 0;
    }
    process.stdout.write(`  added ${addedCount}/${students.length}\r`);
  }

  if (failedCount > 0) {
    console.warn(`\n  ⚠️  ${failedCount} students failed to enroll in elective`);
  }
  console.log(`  ✅ ${addedCount}/${STUDENT_COUNT} students added to elective          `);

  // ── Step 6: Upload 10 MCQ questions ──────────────────────────────────────
  console.log(`\n📝 Step 6/7 — Uploading 10 MCQ questions...`);
  const questionIds = await uploadQuestions(SA_TOKEN);
  console.log(`  ✅ 10 MCQ questions uploaded`);

  // ── Step 7: Create 4 assessments ─────────────────────────────────────────
  console.log(`\n🧪 Step 7/7 — Creating 4 assessments...`);

  //  A: Active, back-and-forth ALLOWED — no wall-clock end_time (per-student timer
  //     via duration_minutes avoids cloud DB timezone misinterpretation of isoOffset())
  const aidBackForth = await createAssessment(SA_TOKEN, electiveId, questionIds, {
    title:         'LT Assessment A — Back & Forth ALLOWED',
    allowBackForth: true,
    startTime:     isoOffset(-30),   // started 30 min ago
    endTime:       null,             // no global wall-clock end
  });
  console.log(`  ✅ Assessment A (back-and-forth ON):  ${aidBackForth}`);

  //  B: Active, back-and-forth DISABLED — no wall-clock end_time
  const aidNoBackForth = await createAssessment(SA_TOKEN, electiveId, questionIds, {
    title:         'LT Assessment B — Back & Forth DISABLED',
    allowBackForth: false,
    startTime:     isoOffset(-30),   // started 30 min ago
    endTime:       null,             // no global wall-clock end
  });
  console.log(`  ✅ Assessment B (back-and-forth OFF): ${aidNoBackForth}`);

  //  C: FUTURE — start_time is 24 hours from now → /start must return 4xx
  //     Use 1440 min (24h) to safely beat any server timezone offset (+5:30 etc.)
  const aidFuture = await createAssessment(SA_TOKEN, electiveId, questionIds, {
    title:         'LT Assessment C — FUTURE (not started yet)',
    allowBackForth: true,
    startTime:     isoOffset(+1440),  // 24 hours from now — safely future
    endTime:       null,              // no wall-clock end (only time-gate is startTime)
  });
  console.log(`  ✅ Assessment C (future, blocked):    ${aidFuture}`);

  //  D: EXPIRED — end_time was 1 hour ago → /start must return 4xx
  const aidExpired = await createAssessment(SA_TOKEN, electiveId, questionIds, {
    title:         'LT Assessment D — EXPIRED (already ended)',
    allowBackForth: true,
    startTime:     isoOffset(-120),  // started 2 hours ago
    endTime:       isoOffset(-60),   // ended 1 hour ago
  });
  console.log(`  ✅ Assessment D (expired, blocked):   ${aidExpired}`);

  // ── Write config for k6 ────────────────────────────────────────────────────
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const config = {
    apiBase:      API_BASE,
    orgSlug:      ORG_SLUG,
    orgId:        ORG_ID,
    electiveId,
    questionCount: questionIds.length,
    studentCount:  students.length,

    // 4 assessment IDs — k6 scenarios each use a different one
    assessments: {
      backForthOn:  aidBackForth,    // expect 200 on /start, test nav
      backForthOff: aidNoBackForth,  // expect 200 on /start, test no nav
      future:       aidFuture,       // expect 4xx on /start
      expired:      aidExpired,      // expect 4xx on /start
    },

    // Legacy field — k6 default scenario uses this (backForthOn assessment)
    assessmentId: aidBackForth,

    correctAnswers: CORRECT_ANSWERS,

    tokens,
    students: students.map((s, i) => ({
      email: s.email,
      name:  s.name,
      usn:   s.usn,
      // Cycle through 5 score profiles so leaderboard has visible spread
      scoreProfile: ['all_correct','mostly_correct','half','few_correct','all_wrong'][i % 5],
    })),
    seededAt: new Date().toISOString(),
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(config, null, 2));

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log('  ✅  SEEDING COMPLETE');
  console.log('══════════════════════════════════════════════════════════════');
  console.log(`  Students  : ${STUDENT_COUNT}`);
  console.log(`  Elective  : ${electiveId}`);
  console.log(`  Assess A  : ${aidBackForth}  (back-forth ON,  active)`);
  console.log(`  Assess B  : ${aidNoBackForth} (back-forth OFF, active)`);
  console.log(`  Assess C  : ${aidFuture}      (future  → blocked)`);
  console.log(`  Assess D  : ${aidExpired}     (expired → blocked)`);
  console.log(`  Config    : ${OUTPUT_FILE}`);
  console.log('\n  Next steps:');
  console.log('  cd CodePenguin-Frontend');
  console.log('  k6 run tests/load/k6-elective-load-test.js\n');
}

main().catch(err => {
  console.error('\n❌ Seeding failed:', err.message);
  process.exit(1);
});
