/**
 * Quick test script for Questions API endpoints.
 * Run: node test_questions.js
 */
require("dotenv").config();
const jwt = require("jsonwebtoken");
const http = require("http");

// Generate a fresh test JWT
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
    console.log("=== Testing Questions API ===\n");

    // 1. Create a coding question
    console.log("1. POST /api/questions (coding)");
    const create1 = await request("POST", "/api/questions", {
        title: "Two Sum",
        description:
            "Given an array of integers, return indices of two numbers that add up to target.",
        type: "coding",
        difficulty: "easy",
        subject: "DSA",
        topic: "Arrays",
        marks: 10,
        tags: ["arrays", "hashmap", "amazon"],
        metadata: {
            testCases: [
                { input: "[2,7,11,15] 9", output: "[0,1]", isHidden: false },
                { input: "[3,2,4] 6", output: "[1,2]", isHidden: true },
            ],
            starterCode: { python: "def two_sum(nums, target):\n    pass" },
        },
    });
    console.log(`   Status: ${create1.status}`);
    console.log(`   ID: ${create1.body.question?.id}`);
    const codingId = create1.body.question?.id;

    // 2. Create an MCQ question
    console.log("\n2. POST /api/questions (mcq)");
    const create2 = await request("POST", "/api/questions", {
        title: "What is a deadlock?",
        description:
            "Which of the following best describes a deadlock in operating systems?",
        type: "mcq",
        difficulty: "medium",
        subject: "OS",
        topic: "Deadlock",
        marks: 2,
        metadata: {
            options: [
                "A process waiting for CPU",
                "Two processes waiting for each other",
                "A process in ready queue",
                "A terminated process",
            ],
            correctOption: 1,
            negativeMarks: 0.5,
        },
    });
    console.log(`   Status: ${create2.status}`);
    console.log(`   ID: ${create2.body.question?.id}`);

    // 3. Create without required field (should fail)
    console.log("\n3. POST /api/questions (missing fields - should fail)");
    const create3 = await request("POST", "/api/questions", {
        title: "Incomplete",
    });
    console.log(`   Status: ${create3.status} (expected 400)`);
    console.log(`   Message: ${create3.body.message}`);

    // 4. Create coding without testCases (should fail metadata validation)
    console.log("\n4. POST /api/questions (bad metadata - should fail)");
    const create4 = await request("POST", "/api/questions", {
        title: "Bad Coding",
        description: "Missing test cases",
        type: "coding",
        difficulty: "easy",
        subject: "DSA",
        metadata: { starterCode: {} },
    });
    console.log(`   Status: ${create4.status} (expected 400)`);
    console.log(`   Message: ${create4.body.message}`);

    // 5. GET all questions
    console.log("\n5. GET /api/questions");
    const list = await request("GET", "/api/questions");
    console.log(`   Status: ${list.status}`);
    console.log(`   Total: ${list.body.pagination?.totalCount}`);
    console.log(`   Page: ${list.body.pagination?.page}/${list.body.pagination?.totalPages}`);

    // 6. GET with filters
    console.log("\n6. GET /api/questions?type=mcq&difficulty=medium");
    const filtered = await request(
        "GET",
        "/api/questions?type=mcq&difficulty=medium"
    );
    console.log(`   Status: ${filtered.status}`);
    console.log(`   Results: ${filtered.body.pagination?.totalCount}`);

    // 7. GET single question by ID
    if (codingId) {
        console.log(`\n7. GET /api/questions/${codingId}`);
        const single = await request("GET", `/api/questions/${codingId}`);
        console.log(`   Status: ${single.status}`);
        console.log(`   Title: ${single.body.question?.title}`);
        console.log(`   Has metadata: ${!!single.body.question?.metadata}`);
    }

    // 8. UPDATE question
    if (codingId) {
        console.log(`\n8. PUT /api/questions/${codingId}`);
        const updated = await request("PUT", `/api/questions/${codingId}`, {
            title: "Two Sum (Updated)",
            difficulty: "medium",
            marks: 15,
        });
        console.log(`   Status: ${updated.status}`);
        console.log(`   New title: ${updated.body.question?.title}`);
        console.log(`   New difficulty: ${updated.body.question?.difficulty}`);
    }

    // 9. DEACTIVATE question
    if (codingId) {
        console.log(`\n9. PATCH /api/questions/${codingId}/deactivate`);
        const deactivated = await request(
            "PATCH",
            `/api/questions/${codingId}/deactivate`
        );
        console.log(`   Status: ${deactivated.status}`);
        console.log(`   is_active: ${deactivated.body.question?.is_active}`);
    }

    // 10. Verify deactivated question excluded from list
    console.log("\n10. GET /api/questions (should exclude deactivated)");
    const afterDeactivate = await request("GET", "/api/questions");
    console.log(`   Total active: ${afterDeactivate.body.pagination?.totalCount}`);

    // 11. ACTIVATE question back
    if (codingId) {
        console.log(`\n11. PATCH /api/questions/${codingId}/activate`);
        const activated = await request(
            "PATCH",
            `/api/questions/${codingId}/activate`
        );
        console.log(`   Status: ${activated.status}`);
        console.log(`   is_active: ${activated.body.question?.is_active}`);
    }

    // 12. Invalid UUID test
    console.log("\n12. GET /api/questions/not-a-uuid (should fail)");
    const badId = await request("GET", "/api/questions/not-a-uuid");
    console.log(`   Status: ${badId.status} (expected 400)`);

    // 13. No auth test
    console.log("\n13. GET /api/questions (no JWT - should fail)");
    const noAuth = await new Promise((resolve, reject) => {
        const req = http.request(
            {
                hostname: "localhost",
                port: 5000,
                path: "/api/questions",
                method: "GET",
            },
            (res) => {
                let body = "";
                res.on("data", (c) => (body += c));
                res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(body) }));
            }
        );
        req.on("error", reject);
        req.end();
    });
    console.log(`   Status: ${noAuth.status} (expected 401)`);

    console.log("\n=== All tests complete! ===");
}

run().catch(console.error);
