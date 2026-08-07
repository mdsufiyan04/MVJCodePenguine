/**
 * Test script for Submissions API.
 * Run: node test_submissions.js
 */
require("dotenv").config();
const jwt = require("jsonwebtoken");
const http = require("http");

const TOKEN = jwt.sign(
    { userId: 1, email: "test@mvjce.edu.in", role: "student" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
);

function request(method, path, body) {
    return new Promise((resolve, reject) => {
        const data = body ? JSON.stringify(body) : null;
        const req = http.request(
            {
                hostname: "localhost",
                port: 5000,
                path,
                method,
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${TOKEN}`,
                },
            },
            (res) => {
                let chunks = "";
                res.on("data", (c) => (chunks += c));
                res.on("end", () => {
                    try {
                        resolve({ status: res.statusCode, body: JSON.parse(chunks) });
                    } catch {
                        resolve({ status: res.statusCode, body: chunks });
                    }
                });
            }
        );
        req.on("error", reject);
        if (data) req.write(data);
        req.end();
    });
}

async function run() {
    console.log("=== Testing Submissions API ===\n");

    // 1. GET supported languages (dynamic from Judge0)
    console.log("1. GET /api/submissions/languages");
    const langs = await request("GET", "/api/submissions/languages");
    console.log(`   Status: ${langs.status}`);
    console.log(`   Languages count: ${langs.body.languages?.length}`);
    console.log(`   Sample: ${langs.body.languages?.slice(0, 5).map(l => l.name).join(", ")}...`);

    // 2. Submit code (Python hello world against existing question)
    // First get a question ID
    const questions = await request("GET", "/api/questions");
    const codingQ = questions.body.questions?.find(q => q.type === "coding");

    if (!codingQ) {
        console.log("\n⚠️  No coding question found. Creating one first...");
        const create = await request("POST", "/api/questions", {
            title: "Test: Add Two Numbers",
            description: "Write a function that adds two numbers from stdin.",
            type: "coding",
            difficulty: "easy",
            subject: "DSA",
            marks: 5,
            metadata: {
                testCases: [
                    { input: "2 3", output: "5", isHidden: false },
                    { input: "10 20", output: "30", isHidden: true },
                ],
                starterCode: { python: "# read two numbers and print sum" },
            },
        });
        console.log(`   Created question: ${create.body.question?.id}`);
        var questionId = create.body.question?.id;
    } else {
        var questionId = codingQ.id;
        console.log(`\n   Using existing coding question: ${codingQ.title} (${questionId})`);
    }

    // 3. Submit correct Python code
    console.log("\n2. POST /api/submissions (Python code)");
    const submit = await request("POST", "/api/submissions", {
        questionId,
        sourceCode: "a, b = map(int, input().split())\nprint(a + b)",
        language: "python",
    });
    console.log(`   Status: ${submit.status}`);
    console.log(`   Submission ID: ${submit.body.id}`);
    console.log(`   Message: ${submit.body.message}`);
    const submissionId = submit.body.id;

    // 4. Poll for result
    if (submissionId) {
        console.log("\n3. Polling GET /api/submissions/:id ...");
        let attempts = 0;
        let result;
        while (attempts < 15) {
            await new Promise(r => setTimeout(r, 2000));
            result = await request("GET", `/api/submissions/${submissionId}`);
            const status = result.body.submission?.status;
            console.log(`   Attempt ${++attempts}: status = ${status}`);
            if (status !== "processing" && status !== "queued") break;
        }

        if (result) {
            const s = result.body.submission;
            console.log(`\n   ── Final Result ──`);
            console.log(`   Status: ${s?.status}`);
            console.log(`   Passed: ${s?.passed_test_cases}/${s?.total_test_cases}`);
            console.log(`   Time: ${s?.execution_time}s`);
            console.log(`   Memory: ${s?.memory_used} KB`);
            if (s?.test_case_results) {
                s.test_case_results.forEach((tc, i) => {
                    console.log(`   TC${i}: ${tc.status} | output: "${tc.actual_output?.trim()}" | ${tc.execution_time}s`);
                });
            }
        }
    }

    // 5. Submit with invalid language
    console.log("\n4. POST /api/submissions (bad language - should fail)");
    const bad = await request("POST", "/api/submissions", {
        questionId,
        sourceCode: "print('hi')",
        language: "brainfuck_doesnt_exist",
    });
    console.log(`   Status: ${bad.status} (expected 400)`);
    console.log(`   Message: ${bad.body.message}`);

    // 6. GET my submissions
    console.log("\n5. GET /api/submissions/me");
    const mine = await request("GET", "/api/submissions/me");
    console.log(`   Status: ${mine.status}`);
    console.log(`   Total: ${mine.body.pagination?.totalCount}`);

    // 7. No auth test
    console.log("\n6. POST /api/submissions (no JWT - should fail)");
    const noAuth = await new Promise((resolve, reject) => {
        const req = http.request(
            {
                hostname: "localhost", port: 5000, path: "/api/submissions", method: "POST",
                headers: { "Content-Type": "application/json" }
            },
            (res) => {
                let body = "";
                res.on("data", (c) => (body += c));
                res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(body) }));
            }
        );
        req.on("error", reject);
        req.write(JSON.stringify({ questionId, sourceCode: "x", language: "python" }));
        req.end();
    });
    console.log(`   Status: ${noAuth.status} (expected 401)`);

    console.log("\n=== All tests complete! ===");
}

run().catch(console.error);
