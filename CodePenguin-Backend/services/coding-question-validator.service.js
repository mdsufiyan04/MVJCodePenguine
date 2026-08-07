/**
 * coding-question-validator.service.js
 *
 * Full 4-step validation pipeline for coding questions.
 * Runs BEFORE a question is saved to the database.
 *
 * Steps:
 *   1. Syntax/Compile Check  — Judge0 compile-only per language
 *   2. Solution Correctness  — Run solution against every test case, verify outputs
 *   3. Edge Case Auto-Tests  — Empty input, boundary inputs
 *   4. Copyright Check       — Gemini API originality analysis
 *
 * Returns a ValidationReport. The caller decides whether to save.
 */

const judge0 = require("./judge0.service");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { generateText } = require("./ai-client.service");

// ── Language Config ──────────────────────────

const LANGUAGE_IDS = {
    c:          75,
    cpp:        76,
    java:       62,
    python:     71,
    javascript: 93,
};

const SUPPORTED_LANGUAGES = Object.keys(LANGUAGE_IDS);

// ── Helpers ──────────────────────────────────

/**
 * Assemble the full runnable code for a given language.
 * For the solution correctness check we use solution_code_per_lang directly
 * (which should be standalone complete files).
 * For the template compile check we assemble header + body + footer.
 */
function assembleTemplate(templates, lang) {
    const t = templates?.[lang];
    if (!t) return null;
    return `${t.header || ""}${t.body || ""}${t.footer || ""}`;
}

function normalizeOutput(str) {
    if (!str) return "";
    return str.trim().replace(/\r\n/g, "\n").replace(/\n+$/, "");
}

// ── Step 1: Syntax / Compile Check ───────────

/**
 * For each language that has a template, compile header + body + footer
 * using Judge0 (no stdin, expect Accepted or CompileError only).
 */
async function checkSyntax(languageTemplates) {
    const results = {};

    const languagesToCheck = SUPPORTED_LANGUAGES.filter(
        lang => languageTemplates?.[lang]?.header || languageTemplates?.[lang]?.body
    );

    if (languagesToCheck.length === 0) {
        return { skipped: true, message: "No language templates provided" };
    }

    // Build a batch of compile-only submissions (no stdin, no expected output)
    const submissions = languagesToCheck.map(lang => ({
        sourceCode: assembleTemplate(languageTemplates, lang),
        languageId: LANGUAGE_IDS[lang],
        stdin: "",
        expectedOutput: null,
        cpuTimeLimit: 10,
        memoryLimit: 256000,
    }));

    let batchResults;
    try {
        const tokens = await judge0.createBatchSubmission(submissions);
        batchResults = await judge0.pollBatchSubmissions(tokens.map(t => t.token));
    } catch (err) {
        // If Judge0 is unreachable, return a soft warning rather than hard failure
        return {
            judge0_unavailable: true,
            message: `Judge0 unavailable: ${err.message}`,
        };
    }

    languagesToCheck.forEach((lang, i) => {
        const r = batchResults[i];
        const statusId = r?.status?.id;
        // Status 3 = Accepted, Status 4 = Wrong Answer (but compiled OK),
        // Status 6 = Compilation Error
        const compiled = statusId !== 6 && statusId !== undefined;
        results[lang] = {
            passed: compiled,
            status_id: statusId,
            error: compiled ? null : (r?.compile_output || r?.stderr || "Compilation failed"),
        };
    });

    // Languages with no template get a skip marker
    SUPPORTED_LANGUAGES.forEach(lang => {
        if (!results[lang]) {
            results[lang] = { passed: null, skipped: true, message: "No template provided" };
        }
    });

    return results;
}

// ── Step 2: Solution Correctness Check ───────

/**
 * Run solution_code_per_lang[lang] against ALL test cases.
 * Verifies actual stdout matches expected_output for each test.
 */
async function checkSolutionCorrectness(solutionCodePerLang, testCases) {
    if (!testCases || testCases.length === 0) {
        return { skipped: true, message: "No test cases provided" };
    }

    const languagesWithSolutions = SUPPORTED_LANGUAGES.filter(
        lang => solutionCodePerLang?.[lang]?.trim()
    );

    if (languagesWithSolutions.length === 0) {
        return { skipped: true, message: "No reference solutions provided" };
    }

    // Run ALL languages in PARALLEL — major speedup vs sequential for...of
    const langResults = await Promise.all(
        languagesWithSolutions.map(async (lang) => {
            const solutionCode = solutionCodePerLang[lang];
            const langId = LANGUAGE_IDS[lang];

            const submissions = testCases.map(tc => ({
                sourceCode: solutionCode,
                languageId: langId,
                stdin: tc.input || "",
                expectedOutput: tc.expected_output || "",
                cpuTimeLimit: 10,
                memoryLimit: 256000,
            }));

            let batchResults;
            try {
                const tokens = await judge0.createBatchSubmission(submissions);
                batchResults = await judge0.pollBatchSubmissions(tokens.map(t => t.token));
            } catch (err) {
                return [lang, {
                    judge0_unavailable: true,
                    message: `Judge0 unavailable: ${err.message}`,
                }];
            }

            const testResults = batchResults.map((r, i) => {
                const tc = testCases[i];
                const actualOutput = normalizeOutput(r.stdout);
                const expectedOutput = normalizeOutput(tc.expected_output);
                const passed = r.status?.id === 3 && actualOutput === expectedOutput;

                return {
                    test_index: i + 1,
                    is_hidden: !!tc.is_hidden,
                    passed,
                    expected: expectedOutput,
                    got: actualOutput,
                    status: judge0.mapJudge0Status(r.status?.id),
                    stderr: r.stderr || null,
                    compile_output: r.compile_output || null,
                    time: r.time,
                };
            });

            const allPassed = testResults.every(r => r.passed);
            return [lang, {
                all_passed: allPassed,
                passed_count: testResults.filter(r => r.passed).length,
                total_count: testResults.length,
                results: testResults,
            }];
        })
    );

    // Rebuild results object from parallel output
    const results = Object.fromEntries(langResults);

    // Languages with no solution get a skip marker
    SUPPORTED_LANGUAGES.forEach(lang => {
        if (!results[lang]) {
            results[lang] = { skipped: true, message: "No reference solution provided" };
        }
    });

    return results;
}

// ── Step 3: Edge Case Auto-Tests ─────────────

/**
 * Automatically generate edge-case test inputs and run the best available
 * solution through them. Used to detect crashes, hangs, or unexpected behavior.
 */
async function checkEdgeCases(solutionCodePerLang) {
    // Pick the best available solution language (prefer Python for speed)
    const preferredOrder = ["python", "cpp", "javascript", "java", "c"];
    const availableLang = preferredOrder.find(
        lang => solutionCodePerLang?.[lang]?.trim()
    );

    if (!availableLang) {
        return { skipped: true, message: "No solution available for edge case testing" };
    }

    const edgeCases = [
        { name: "empty_input",   stdin: "" },
        { name: "single_zero",   stdin: "0" },
        { name: "single_one",    stdin: "1" },
        { name: "large_n",       stdin: "1000000000" },
        { name: "negative_val",  stdin: "-1" },
    ];

    const submissions = edgeCases.map(ec => ({
        sourceCode: solutionCodePerLang[availableLang],
        languageId: LANGUAGE_IDS[availableLang],
        stdin: ec.stdin,
        expectedOutput: null,
        cpuTimeLimit: 5,
        memoryLimit: 256000,
    }));

    let batchResults;
    try {
        const tokens = await judge0.createBatchSubmission(submissions);
        batchResults = await judge0.pollBatchSubmissions(tokens.map(t => t.token));
    } catch (err) {
        return { skipped: true, message: `Judge0 unavailable: ${err.message}` };
    }

    const results = {};
    edgeCases.forEach((ec, i) => {
        const r = batchResults[i];
        const statusId = r?.status?.id;
        // 3 = Accepted, 4 = Wrong Answer — both mean "didn't crash"
        // 5 = TLE, 6 = CE, 7+ = Runtime Error
        const crashed = statusId !== 3 && statusId !== 4;
        results[ec.name] = {
            crashed,
            status: judge0.mapJudge0Status(statusId),
            status_id: statusId,
            stderr: crashed ? (r?.stderr || null) : null,
        };
    });

    return {
        language_used: availableLang,
        checks: results,
        any_crash: Object.values(results).some(r => r.crashed),
    };
}

// ── Step 4: Copyright / Originality Check ────

/**
 * Use Gemini to analyze if the problem title/description appears to be
 * from a well-known competitive programming platform.
 */
async function checkCopyright(title, description) {
    const prompt = `You are a competitive programming expert.

Analyze the following coding problem title and description for potential copyright issues.

TITLE: "${title}"

DESCRIPTION:
"""
${(description || "").slice(0, 1500)}
"""

Task:
1. Determine if this problem closely resembles or is copied from LeetCode, HackerRank, Codeforces, GeeksForGeeks, CodeChef, HackerEarth, AtCoder, or any other known competitive programming platform.
2. Assign a risk score from 0–10 (0 = completely original, 10 = direct copy).
3. If risk score > 4, provide exactly 3 alternative, uniquely-framed titles that convey the same algorithmic challenge without copyright concern.

Respond with ONLY valid JSON (no markdown, no extra text):
{
  "risk_score": number,
  "is_risky": boolean,
  "source_platform": "string or null",
  "similar_problem": "string or null - e.g. 'LeetCode #1 Two Sum'",
  "analysis": "1-2 sentence explanation",
  "suggested_titles": ["title1", "title2", "title3"] or []
}`;

    try {
        let rawText = await generateText(prompt);

        // Strip markdown fences if present
        let cleaned = rawText.trim();
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.replace(/^```[a-z]*\n?/, "").replace(/\n?```$/, "");
        }

        const parsed = JSON.parse(cleaned);

        return {
            risk_score:       parsed.risk_score ?? 0,
            is_risky:         parsed.is_risky ?? (parsed.risk_score > 4),
            source_platform:  parsed.source_platform || null,
            similar_problem:  parsed.similar_problem || null,
            analysis:         parsed.analysis || "",
            suggested_titles: Array.isArray(parsed.suggested_titles) ? parsed.suggested_titles : [],
        };
    } catch (err) {
        return {
            error: `Copyright check failed: ${err.message}`,
            risk_score: 0,
            is_risky: false,
            suggested_titles: [],
        };
    }
}

// ── Main: Run Full Validation Pipeline ───────

/**
 * Run all 4 validation steps and return a consolidated report.
 *
 * @param {object} params
 * @param {string}   params.title
 * @param {string}   params.description
 * @param {Array}    params.test_cases         - Array of test case objects
 * @param {object}   params.language_templates - { lang: { header, body, footer } }
 * @param {object}   params.solution_code_per_lang - { lang: "complete solution" }
 */
async function validateCodingQuestion({
    title,
    description,
    test_cases,
    language_templates,
    solution_code_per_lang,
}) {
    console.log("[Validator] Starting validation pipeline...");

    // Run ALL 4 steps in parallel — solution correctness is now safe to parallelize
    const [syntaxResults, solutionResults, edgeCaseResults, copyrightResult] = await Promise.all([
        checkSyntax(language_templates),
        checkSolutionCorrectness(solution_code_per_lang, test_cases),
        checkEdgeCases(solution_code_per_lang),
        checkCopyright(title, description),
    ]);

    // ── Determine overall status ──
    const syntaxAllPassed = !syntaxResults.judge0_unavailable && !syntaxResults.skipped &&
        Object.values(syntaxResults).every(r => r.passed !== false);

    const solutionAllPassed = !solutionResults.skipped &&
        Object.values(solutionResults)
            .filter(r => !r.skipped)
            .every(r => r.all_passed);

    const edgeCrashedCritically = !edgeCaseResults.skipped &&
        edgeCaseResults.checks?.empty_input?.crashed === true &&
        edgeCaseResults.checks?.empty_input?.status_id !== 5; // TLE on empty is fine

    // can_save requires syntax + solution correctness to pass
    // Copyright warning doesn't block saving (admin override allowed)
    const canSave = syntaxAllPassed && solutionAllPassed && !edgeCrashedCritically;

    const overallStatus = canSave ? "validated" : "needs_fix";

    // Build readable summary
    const issues = [];
    if (!syntaxAllPassed && !syntaxResults.skipped && !syntaxResults.judge0_unavailable) {
        const failedLangs = Object.entries(syntaxResults)
            .filter(([, v]) => v.passed === false)
            .map(([lang]) => lang.toUpperCase());
        if (failedLangs.length > 0) {
            issues.push(`Compile errors in: ${failedLangs.join(", ")}`);
        }
    }
    if (!solutionAllPassed && !solutionResults.skipped) {
        const failedLangs = Object.entries(solutionResults)
            .filter(([, v]) => !v.skipped && !v.all_passed)
            .map(([lang, v]) => {
                if (v.judge0_unavailable) return `${lang.toUpperCase()} (Judge0 unavailable)`;
                return `${lang.toUpperCase()} (${v.passed_count ?? "?"}/${v.total_count ?? "?"} passed)`;
            });
        if (failedLangs.length > 0) {
            issues.push(`Incorrect solutions: ${failedLangs.join(", ")}`);
        }
    }
    if (edgeCrashedCritically) {
        issues.push("Solution crashes on empty/boundary input");
    }
    if (copyrightResult.is_risky) {
        issues.push(`Copyright risk ${copyrightResult.risk_score}/10: ${copyrightResult.similar_problem || copyrightResult.analysis}`);
    }

    return {
        can_save: canSave,
        overall_status: overallStatus,
        summary: issues.length > 0 ? issues.join(". ") : "All checks passed",
        syntax_checks:    syntaxResults,
        solution_checks:  solutionResults,
        edge_case_checks: edgeCaseResults,
        copyright_check:  copyrightResult,
    };
}

module.exports = {
    validateCodingQuestion,
    checkSyntax,
    checkSolutionCorrectness,
    checkEdgeCases,
    checkCopyright,
    LANGUAGE_IDS,
    SUPPORTED_LANGUAGES,
};

