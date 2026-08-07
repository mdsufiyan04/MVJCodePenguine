/**
 * End-to-End test: Create question → Submit correct code → Get ACCEPTED result
 * Run: node test_e2e.js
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

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function run() {
    console.log("========================================");
    console.log("   CodePenguin E2E Submission Test");
    console.log("========================================\n");

    // ── Step 1: Create a question with simple test cases ──
    console.log("STEP 1: Creating question...");

    const sourceCode = [
        "a = int(input())",
        "b = int(input())",
        "print(a + b)",
    ].join("\n");

    const questionData = {
        title: "E2E Test: Add Two Numbers",
        description:
            "Read two integers (one per line) from stdin and print their sum.",
        type: "coding",
        difficulty: "easy",
        subject: "DSA",
        topic: "Basics",
        marks: 5,
        tags: ["e2e-test", "basics"],
        metadata: {
            testCases: [
                { input: "2\n3", output: "5", isHidden: false },
                { input: "10\n20", output: "30", isHidden: false },
                { input: "-5\n15", output: "10", isHidden: true },
            ],
            starterCode: {
                python: "# Read two integers and print their sum",
            },
        },
    };

    const createRes = await request("POST", "/api/questions", questionData);
    if (createRes.status !== 201) {
        console.error("Failed to create question:", createRes.body);
        return;
    }

    const questionId = createRes.body.question.id;
    console.log(`   ✅ Question created: ${questionId}`);
    console.log(`   Title: ${createRes.body.question.title}`);
    console.log(`   Test cases: ${questionData.metadata.testCases.length}`);

    // ── Step 2: Submit CORRECT Python code ──
    console.log("\nSTEP 2: Submitting correct Python code...");

    const submitRes = await request("POST", "/api/submissions", {
        questionId: questionId,
        sourceCode: sourceCode,
        language: "python",
    });

    if (submitRes.status !== 201) {
        console.error("Failed to submit:", submitRes.body);
        return;
    }

    const submissionId = submitRes.body.id;
    console.log(`   ✅ Submission created: ${submissionId}`);
    console.log(`   Status: ${submitRes.body.status}`);

    // ── Step 3: Poll until result is ready ──
    console.log("\nSTEP 3: Waiting for Judge0 to process...");

    let result = null;
    for (let attempt = 1; attempt <= 20; attempt++) {
        await sleep(2000);
        const pollRes = await request("GET", `/api/submissions/${submissionId}`);
        const status = pollRes.body.submission?.status;
        process.stdout.write(`   Poll #${attempt}: ${status}`);

        if (status !== "processing" && status !== "queued") {
            result = pollRes.body.submission;
            console.log(" ✅ Done!");
            break;
        }
        console.log(" ⏳");
    }

    if (!result) {
        console.error("   ❌ Timed out waiting for result");
        return;
    }

    // ── Step 4: Display results ──
    console.log("\n========================================");
    console.log("   RESULTS");
    console.log("========================================");
    console.log(`   Verdict:     ${result.status.toUpperCase()}`);
    console.log(
        `   Passed:      ${result.passed_test_cases} / ${result.total_test_cases}`
    );
    console.log(`   Time:        ${result.execution_time}s`);
    console.log(`   Memory:      ${result.memory_used} KB`);

    if (result.compile_output) {
        console.log(`   Compile:     ${result.compile_output}`);
    }
    if (result.stderr) {
        console.log(`   Stderr:      ${result.stderr}`);
    }

    console.log("\n   ── Per Test Case ──");
    if (result.test_case_results) {
        result.test_case_results.forEach((tc, i) => {
            const icon = tc.status === "accepted" ? "✅" : "❌";
            const output = tc.actual_output
                ? tc.actual_output.trim()
                : "(no output)";
            console.log(
                `   TC${i}: ${icon} ${tc.status} | output: "${output}" | ${tc.execution_time}s | ${tc.memory_used} KB`
            );
        });
    }

    // ── Step 5: Submit WRONG code to test wrong_answer ──
    console.log("\n\nSTEP 5: Submitting WRONG code (should fail)...");

    const wrongRes = await request("POST", "/api/submissions", {
        questionId: questionId,
        sourceCode: "print(999)",
        language: "python",
    });

    const wrongId = wrongRes.body.id;
    console.log(`   Submission: ${wrongId}`);

    let wrongResult = null;
    for (let attempt = 1; attempt <= 15; attempt++) {
        await sleep(2000);
        const pollRes = await request("GET", `/api/submissions/${wrongId}`);
        const status = pollRes.body.submission?.status;
        if (status !== "processing" && status !== "queued") {
            wrongResult = pollRes.body.submission;
            break;
        }
    }

    if (wrongResult) {
        console.log(`   Verdict:     ${wrongResult.status.toUpperCase()}`);
        console.log(
            `   Passed:      ${wrongResult.passed_test_cases} / ${wrongResult.total_test_cases}`
        );
    }

    // ── Step 6: Check user submission history ──
    console.log("\nSTEP 6: Checking submission history...");
    const historyRes = await request("GET", "/api/submissions/me");
    console.log(`   Total submissions: ${historyRes.body.pagination?.totalCount}`);

    console.log("\n========================================");
    console.log("   E2E TEST COMPLETE");
    console.log("========================================");
}

run().catch((err) => {
    console.error("Test failed:", err.message);
    process.exit(1);
});
