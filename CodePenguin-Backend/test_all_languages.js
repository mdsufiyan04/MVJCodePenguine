/**
 * Multi-language test: Submit correct "Add Two Numbers" code in
 * Python, Java, C++, C, JavaScript — all against the same question.
 *
 * Run: node test_all_languages.js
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

// ── Correct solutions in each language ──

const SOLUTIONS = {
    python: [
        "a = int(input())",
        "b = int(input())",
        "print(a + b)",
    ].join("\n"),

    java: [
        "import java.util.Scanner;",
        "public class Main {",
        "    public static void main(String[] args) {",
        "        Scanner sc = new Scanner(System.in);",
        "        int a = sc.nextInt();",
        "        int b = sc.nextInt();",
        "        System.out.println(a + b);",
        "    }",
        "}",
    ].join("\n"),

    cpp: [
        "#include <iostream>",
        "using namespace std;",
        "int main() {",
        "    int a, b;",
        "    cin >> a >> b;",
        "    cout << a + b << endl;",
        "    return 0;",
        "}",
    ].join("\n"),

    c: [
        "#include <stdio.h>",
        "int main() {",
        "    int a, b;",
        "    scanf(\"%d %d\", &a, &b);",
        "    printf(\"%d\\n\", a + b);",
        "    return 0;",
        "}",
    ].join("\n"),

    javascript: [
        "const fs = require('fs');",
        "const input = fs.readFileSync('/dev/stdin', 'utf8').trim().split('\\n');",
        "const a = parseInt(input[0]);",
        "const b = parseInt(input[1]);",
        "console.log(a + b);",
    ].join("\n"),
};

async function pollResult(submissionId) {
    for (let i = 1; i <= 25; i++) {
        await sleep(2000);
        const res = await request("GET", `/api/submissions/${submissionId}`);
        const s = res.body.submission;
        if (s && s.status !== "processing" && s.status !== "queued") {
            return s;
        }
    }
    return null;
}

async function run() {
    console.log("╔════════════════════════════════════════════╗");
    console.log("║   Multi-Language Submission Test           ║");
    console.log("╚════════════════════════════════════════════╝\n");

    // Step 1: Create question
    console.log("Creating question: Add Two Numbers...");
    const qRes = await request("POST", "/api/questions", {
        title: "Multi-Lang Test: Add Two Numbers",
        description: "Read two integers (one per line) and print their sum.",
        type: "coding",
        difficulty: "easy",
        subject: "DSA",
        topic: "Basics",
        marks: 5,
        metadata: {
            testCases: [
                { input: "2\n3", output: "5", isHidden: false },
                { input: "100\n200", output: "300", isHidden: false },
                { input: "-10\n10", output: "0", isHidden: true },
            ],
        },
    });

    if (qRes.status !== 201) {
        console.error("Failed to create question:", qRes.body);
        return;
    }

    const questionId = qRes.body.question.id;
    console.log(`✅ Question: ${questionId}\n`);

    // Step 2: Submit in each language
    const results = [];
    const languages = Object.keys(SOLUTIONS);

    for (const lang of languages) {
        console.log(`── Submitting ${lang.toUpperCase()} ──`);

        const subRes = await request("POST", "/api/submissions", {
            questionId,
            sourceCode: SOLUTIONS[lang],
            language: lang,
        });

        if (subRes.status !== 201) {
            console.log(`   ❌ Submit failed: ${subRes.body.message}`);
            results.push({ lang, status: "SUBMIT_FAILED", passed: "-", total: "-" });
            continue;
        }

        console.log(`   Submitted: ${subRes.body.id}`);
        console.log(`   Waiting for Judge0...`);

        const result = await pollResult(subRes.body.id);

        if (!result) {
            console.log(`   ❌ Timed out`);
            results.push({ lang, status: "TIMEOUT", passed: "-", total: "-" });
            continue;
        }

        const icon = result.status === "accepted" ? "✅" : "❌";
        console.log(
            `   ${icon} ${result.status.toUpperCase()} — ${result.passed_test_cases}/${result.total_test_cases} | ${result.execution_time}s | ${result.memory_used} KB`
        );

        if (result.test_case_results) {
            result.test_case_results.forEach((tc, i) => {
                const tcIcon = tc.status === "accepted" ? "✅" : "❌";
                const out = tc.actual_output ? tc.actual_output.trim() : "(none)";
                console.log(`      TC${i}: ${tcIcon} output="${out}"`);
            });
        }

        if (result.status !== "accepted" && result.stderr) {
            console.log(`      stderr: ${result.stderr.substring(0, 200)}`);
        }
        if (result.status !== "accepted" && result.compile_output) {
            console.log(`      compile: ${result.compile_output.substring(0, 200)}`);
        }

        results.push({
            lang,
            status: result.status.toUpperCase(),
            passed: result.passed_test_cases,
            total: result.total_test_cases,
            time: result.execution_time,
            memory: result.memory_used,
        });

        console.log("");
    }

    // Summary table
    console.log("╔════════════════════════════════════════════════════╗");
    console.log("║              SUMMARY                              ║");
    console.log("╠═══════════════╦════════════════╦═══════╦══════════╣");
    console.log("║ Language      ║ Verdict        ║ TC    ║ Time     ║");
    console.log("╠═══════════════╬════════════════╬═══════╬══════════╣");

    for (const r of results) {
        const lang = r.lang.padEnd(13);
        const verdict = r.status.padEnd(14);
        const tc = `${r.passed}/${r.total}`.padEnd(5);
        const time = r.time ? `${r.time}s`.padEnd(8) : "-".padEnd(8);
        console.log(`║ ${lang} ║ ${verdict} ║ ${tc} ║ ${time} ║`);
    }

    console.log("╚═══════════════╩════════════════╩═══════╩══════════╝");

    const allPassed = results.every((r) => r.status === "ACCEPTED");
    console.log(
        allPassed
            ? "\n🎉 ALL LANGUAGES PASSED!"
            : "\n⚠️  Some languages failed — check stderr/compile output above."
    );
}

run().catch((err) => {
    console.error("Test failed:", err.message);
    process.exit(1);
});
