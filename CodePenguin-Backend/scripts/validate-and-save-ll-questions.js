/**
 * validate-and-save-ll-questions.js
 *
 * 1. For each linked list question, build complete programs
 *    (reference solution + testRunner) for all 5 languages.
 * 2. Submit to Judge0 and verify all CASE_N_ACCEPTED.
 * 3. If validation passes, insert into the global CodePenguin question bank.
 *
 * Usage:  node scripts/validate-and-save-ll-questions.js
 *
 * Requires .env.local with DATABASE_URL, JUDGE0_BASE_URL, JWT_SECRET.
 * Run from the CodePenguin-Backend directory.
 */

require("dotenv").config({ path: ".env.local" });

const fetch   = (...args) => import("node-fetch").then(m => m.default(...args));
const { Pool }  = require("pg");

// ── DB connection ──────────────────────────────────────────────────────────
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

// ── Judge0 helpers ─────────────────────────────────────────────────────────
const J0_BASE = process.env.JUDGE0_BASE_URL;
const J0_KEY  = process.env.JUDGE0_API_KEY || "";

const LANG_IDS = { python: 71, java: 62, javascript: 93, cpp: 76, c: 75 };

async function j0(path, opts = {}) {
    const headers = { "Content-Type": "application/json" };
    if (J0_KEY) headers["X-Auth-Token"] = J0_KEY;
    const res = await fetch(`${J0_BASE}${path}`, { headers, ...opts });
    if (!res.ok) throw new Error(`Judge0 ${res.status}: ${await res.text()}`);
    return res.json();
}

async function submitBatch(submissions) {
    const body = { submissions: submissions.map(s => ({
        source_code: s.code,
        language_id: s.langId,
        stdin: "",
    }))};
    const tokens = await j0("/submissions/batch?base64_encoded=false", {
        method: "POST",
        body: JSON.stringify(body),
    });
    return tokens.map(t => t.token);
}

async function pollBatch(tokens, maxWait = 90000) {
    const start = Date.now();
    while (Date.now() - start < maxWait) {
        await new Promise(r => setTimeout(r, 2500));
        const tokenStr = tokens.join(",");
        const res = await j0(`/submissions/batch?tokens=${tokenStr}&base64_encoded=false&fields=token,status_id,stdout,stderr,compile_output`);
        // Judge0 returns either { submissions: [...] } or directly an array
        const results = Array.isArray(res) ? res : (res.submissions || []);
        // Filter out null entries; wait if any are still in queue (status_id 1 or 2)
        const valid = results.filter(r => r !== null);
        if (valid.length === tokens.length && valid.every(r => r.status_id >= 3)) {
            return valid;
        }
        // If nulls are persistent (batch not found), break early to avoid infinite loop
        if (valid.length === 0 && Date.now() - start > 15000) {
            throw new Error("Judge0 returned empty batch results — check language IDs or Judge0 endpoint");
        }
    }
    throw new Error("Judge0 poll timed out");
}

// ── Reference solutions (injected before runner code) ─────────────────────

const SOLUTIONS = {
    "Find Middle Node of Doubly Linked List": {
        python:     `class Solution:\n    def findMiddle(self, head):\n        slow = head\n        fast = head\n        while fast and fast.next:\n            slow = slow.next\n            fast = fast.next.next\n        return slow\n`,
        java:       `class Solution {\n    public Node findMiddle(Node head) {\n        Node slow = head, fast = head;\n        while (fast != null && fast.next != null) {\n            slow = slow.next;\n            fast = fast.next.next;\n        }\n        return slow;\n    }\n}\n`,
        javascript: `class Solution {\n    findMiddle(head) {\n        let slow = head, fast = head;\n        while (fast && fast.next) { slow = slow.next; fast = fast.next.next; }\n        return slow;\n    }\n}\n`,
        cpp:        `#include <iostream>\n#include <vector>\nusing namespace std;\nstruct Node { int val; Node *prev, *next; Node(int x):val(x),prev(NULL),next(NULL){} };\nclass Solution {\npublic:\n    Node* findMiddle(Node* head) {\n        Node* slow = head; Node* fast = head;\n        while (fast && fast->next) { slow = slow->next; fast = fast->next->next; }\n        return slow;\n    }\n};\n`,
        c:          `#include <stdio.h>\n#include <stdlib.h>\nstruct Node { int val; struct Node *prev, *next; };\nstruct Node* findMiddle(struct Node* head) {\n    struct Node* slow = head; struct Node* fast = head;\n    while (fast && fast->next) { slow = slow->next; fast = fast->next->next; }\n    return slow;\n}\n`,
    },
    "Remove Duplicates from Sorted Doubly Linked List": {
        python:     `class Solution:\n    def removeDuplicates(self, head):\n        curr = head\n        while curr and curr.next:\n            if curr.val == curr.next.val:\n                curr.next = curr.next.next\n                if curr.next: curr.next.prev = curr\n            else:\n                curr = curr.next\n        return head\n`,
        java:       `class Solution {\n    public Node removeDuplicates(Node head) {\n        Node curr = head;\n        while (curr != null && curr.next != null) {\n            if (curr.val == curr.next.val) {\n                curr.next = curr.next.next;\n                if (curr.next != null) curr.next.prev = curr;\n            } else { curr = curr.next; }\n        }\n        return head;\n    }\n}\n`,
        javascript: `class Solution {\n    removeDuplicates(head) {\n        let curr = head;\n        while (curr && curr.next) {\n            if (curr.val === curr.next.val) { curr.next = curr.next.next; if (curr.next) curr.next.prev = curr; }\n            else { curr = curr.next; }\n        }\n        return head;\n    }\n}\n`,
        cpp:        `#include <iostream>\n#include <vector>\nusing namespace std;\nstruct Node { int val; Node *prev, *next; Node(int x):val(x),prev(NULL),next(NULL){} };\nclass Solution {\npublic:\n    Node* removeDuplicates(Node* head) {\n        Node* curr = head;\n        while (curr && curr->next) {\n            if (curr->val == curr->next->val) { curr->next = curr->next->next; if (curr->next) curr->next->prev = curr; }\n            else { curr = curr->next; }\n        }\n        return head;\n    }\n};\n`,
        c:          `#include <stdio.h>\n#include <stdlib.h>\nstruct Node { int val; struct Node *prev, *next; };\nstruct Node* removeDuplicates(struct Node* head) {\n    struct Node* curr = head;\n    while (curr && curr->next) {\n        if (curr->val == curr->next->val) { curr->next = curr->next->next; if (curr->next) curr->next->prev = curr; }\n        else { curr = curr->next; }\n    }\n    return head;\n}\n`,
    },
    "Check if Doubly Linked List is Palindrome": {
        python:     `class Solution:\n    def isPalindrome(self, head) -> bool:\n        vals = []\n        curr = head\n        while curr: vals.append(curr.val); curr = curr.next\n        return vals == vals[::-1]\n`,
        java:       `class Solution {\n    public boolean isPalindrome(Node head) {\n        java.util.List<Integer> vals = new java.util.ArrayList<>();\n        Node curr = head;\n        while (curr != null) { vals.add(curr.val); curr = curr.next; }\n        int n = vals.size();\n        for (int i = 0; i < n / 2; i++) { if (!vals.get(i).equals(vals.get(n-1-i))) return false; }\n        return true;\n    }\n}\n`,
        javascript: `class Solution {\n    isPalindrome(head) {\n        const vals = []; let curr = head;\n        while (curr) { vals.push(curr.val); curr = curr.next; }\n        return JSON.stringify(vals) === JSON.stringify([...vals].reverse());\n    }\n}\n`,
        cpp:        `#include <iostream>\n#include <vector>\nusing namespace std;\nstruct Node { int val; Node *prev, *next; Node(int x):val(x),prev(NULL),next(NULL){} };\nclass Solution {\npublic:\n    bool isPalindrome(Node* head) {\n        vector<int> vals;\n        while (head) { vals.push_back(head->val); head = head->next; }\n        int n = vals.size();\n        for (int i = 0; i < n/2; i++) { if (vals[i] != vals[n-1-i]) return false; }\n        return true;\n    }\n};\n`,
        c:          `#include <stdio.h>\n#include <stdlib.h>\nstruct Node { int val; struct Node *prev, *next; };\nint isPalindrome(struct Node* head) {\n    int vals[100], n = 0;\n    while (head) { vals[n++] = head->val; head = head->next; }\n    for (int i = 0; i < n/2; i++) { if (vals[i] != vals[n-1-i]) return 0; }\n    return 1;\n}\n`,
    },
};

// ── Extract runner code from testRunner JSON string ────────────────────────
function extractRunner(testRunnerJsonStr) {
    const parsed = JSON.parse(testRunnerJsonStr);
    return parsed.runner;
}

// ── Build full program = solution + runner ─────────────────────────────────
function buildProgram(lang, solution, runnerCode) {
    // For Python/JS: solution then runner
    // For Java/C++/C: they already include the full struct/class in the runner
    return `${solution}\n${runnerCode}`;
}

// ── Expected output for a 10-case fully-passing question ───────────────────
function expectedOutput() {
    return "START_RUNNER\n" + Array.from({length: 10}, (_, i) => `CASE_${i}_ACCEPTED`).join("\n") + "\n";
}

// ── Check stdout matches all CASE_N_ACCEPTED ───────────────────────────────
function checkOutput(stdout) {
    if (!stdout) return { passed: false, details: "No output" };
    const missing = [];
    for (let i = 0; i < 10; i++) {
        if (!stdout.includes(`CASE_${i}_ACCEPTED`)) missing.push(i);
    }
    return { passed: missing.length === 0, details: missing.length ? `Failed cases: ${missing.join(", ")}` : "All 10 passed" };
}

// ── Save question to DB ────────────────────────────────────────────────────
async function saveQuestion(q) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const qRes = await client.query(
            `INSERT INTO questions
               (type, difficulty, title, description, tags, is_reusable, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
             RETURNING id`,
            [
                "coding",
                q.difficultyLevel.toLowerCase(),
                q.title,
                q.description,
                ["linked-list", "data-structures"],
                true,
                null,   // platform-created (no specific user)
            ]
        );

        const questionId = qRes.rows[0].id;

        // Build language_templates from initialCode (split at DRIVER CODE START)
        const languageTemplates = {};
        const langs = ["python", "java", "javascript", "cpp", "c"];
        for (const lang of langs) {
            const code = q.initialCode?.[lang] || "";
            const splitMarker = "// --- DRIVER CODE START ---";
            const pyMarker    = "# --- DRIVER CODE START ---";
            const marker = lang === "python" ? pyMarker : splitMarker;
            const idx = code.indexOf(marker);
            if (idx !== -1) {
                languageTemplates[lang] = {
                    header: "",   // Node class comes from runner
                    body:   code.substring(0, idx).trimEnd(),
                    footer: code.substring(idx),
                };
            } else {
                languageTemplates[lang] = { header: "", body: code, footer: "" };
            }
        }

        // Build test_cases: one test case per language using the testRunner output
        // We store the expected output (all CASE_N_ACCEPTED) as the expected_output
        // Since all languages share the same logical test cases, we use Python as reference
        const testCases = Array.from({ length: 10 }, (_, i) => ({
            input:           "",
            expected_output: `CASE_${i}_ACCEPTED`,
            is_hidden:       i > 1,  // first 2 visible, rest hidden
        }));

        // solution_code: Python reference solution
        const solutionCode = SOLUTIONS[q.title]?.python || "";

        // Store full testRunner in language_templates under a "runner" key
        const fullTemplates = {};
        for (const lang of langs) {
            fullTemplates[lang] = {
                ...languageTemplates[lang],
                runner: q.testRunner?.[lang] || null,
            };
        }

        await client.query(
            `INSERT INTO question_code_details
               (question_id, expected_output,
                test_cases,
                constraints, input_format, output_format,
                cpu_time_limit, memory_limit, language_templates, solution_code_per_lang)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
                questionId,
                expectedOutput(),
                JSON.stringify(testCases),
                (q.constraints || []).join("\n"),
                "Driver code (Node class) is provided automatically.",
                "Return as specified by the problem.",
                5.0,
                262144,
                JSON.stringify(fullTemplates),
                JSON.stringify(solutionCodePerLang || {}),
            ]
        );

        await client.query("COMMIT");
        return questionId;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// ── Main ───────────────────────────────────────────────────────────────────
async function main() {
    const questions = require("C:/Users/garvl/.gemini/antigravity/brain/4576deb4-2423-418e-a30c-671bd491f815/scratch/linked-list-questions.json");

    const LANGS = ["python", "java", "javascript", "cpp", "c"];

    for (const q of questions) {
        console.log(`\n${"=".repeat(60)}`);
        console.log(`📝 Validating: "${q.title}"`);
        console.log("=".repeat(60));

        const solutions = SOLUTIONS[q.title];
        if (!solutions) {
            console.error(`  ❌ No reference solution found for "${q.title}"`);
            continue;
        }

        // Build programs
        const submissions = LANGS.map(lang => {
            const runner  = extractRunner(q.testRunner[lang]);
            const code    = buildProgram(lang, solutions[lang], runner);
            return { lang, code, langId: LANG_IDS[lang] };
        });

        // Submit to Judge0
        console.log("  ⏳ Submitting to Judge0...");
        let tokens;
        try {
            tokens = await submitBatch(submissions.map(s => ({ code: s.code, langId: s.langId })));
        } catch (err) {
            console.error(`  ❌ Judge0 submit failed: ${err.message}`);
            continue;
        }

        // Poll
        let results;
        try {
            results = await pollBatch(tokens);
        } catch (err) {
            console.error(`  ❌ Judge0 poll failed: ${err.message}`);
            continue;
        }

        // Check results
        let allPassed = true;
        for (let i = 0; i < LANGS.length; i++) {
            const lang   = LANGS[i];
            const result = results[i];
            const stdout = result.stdout || "";
            const stderr = result.stderr || result.compile_output || "";
            const check  = checkOutput(stdout);

            const icon = check.passed ? "✅" : "❌";
            console.log(`  ${icon} ${lang.padEnd(12)} → ${check.details}`);
            if (!check.passed && stderr) {
                console.log(`       stderr: ${stderr.slice(0, 200)}`);
            }
            if (!check.passed) allPassed = false;
        }

        if (!allPassed) {
            console.log(`\n  ⚠️  Skipping save — validation failed for "${q.title}"`);
            continue;
        }

        // Save to DB
        console.log(`\n  💾 All languages passed — saving to question bank...`);
        try {
            const id = await saveQuestion(q);
            console.log(`  ✅ Saved!  question_id = ${id}`);
        } catch (err) {
            console.error(`  ❌ DB save failed: ${err.message}`);
        }
    }

    await pool.end();
    console.log("\n✅ Done.");
}

main().catch(err => {
    console.error("Fatal:", err);
    process.exit(1);
});
