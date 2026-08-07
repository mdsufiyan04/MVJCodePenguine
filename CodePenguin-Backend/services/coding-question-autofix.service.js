/**
 * coding-question-autofix.service.js
 *
 * Auto-Fix Agent — Groq-primary (Gemini fallback).
 *
 * Receives a failed question + full validation report.
 * Detects root cause (empty output, compile error, wrong logic)
 * and rewrites the solution code to pass validation.
 */

const { GoogleGenerativeAI } = require("@google/generative-ai");
const { generateText } = require("./ai-client.service");

// ── Build Failure Summary ─────────────────────

function buildFailureSummary(validationReport) {
    const lines = [];

    const syntaxErrors = Object.entries(validationReport.syntax_checks || {})
        .filter(([, r]) => r.passed === false && !r.skipped)
        .map(([lang, r]) => `  - ${lang}: ${r.error || "Compilation failed"}`);
    if (syntaxErrors.length) {
        lines.push("SYNTAX/COMPILE ERRORS:");
        lines.push(...syntaxErrors);
    }

    const solutionErrors = Object.entries(validationReport.solution_checks || {})
        .filter(([, r]) => !r.skipped && r.all_passed === false)
        .map(([lang, r]) => {
            const failed = (r.results || []).filter(t => !t.passed);
            const details = failed.slice(0, 3).map(t =>
                `    Test ${t.test_index}: expected "${t.expected?.trim()}", got "${t.got?.trim()}" (status: ${t.status})`
            ).join("\n");
            return `  - ${lang}: ${r.passed_count}/${r.total_count} passed\n${details}`;
        });
    if (solutionErrors.length) {
        lines.push("\nSOLUTION CORRECTNESS FAILURES:");
        lines.push(...solutionErrors);
    }

    const edgeFails = Object.entries(validationReport.edge_case_checks?.checks || {})
        .filter(([, r]) => r.crashed)
        .map(([name, r]) => `  - ${name}: ${r.status}`);
    if (edgeFails.length) {
        lines.push("\nEDGE CASE CRASHES:");
        lines.push(...edgeFails);
    }

    return lines.join("\n") || "Unknown failures — re-check all code.";
}

// ── Build Prompt ─────────────────────────────

function buildAutoFixPrompt(question, validationReport) {
    const failureSummary = buildFailureSummary(validationReport);

    const failedLangs = new Set();
    Object.entries(validationReport.syntax_checks || {}).forEach(([lang, r]) => {
        if (r.passed === false) failedLangs.add(lang);
    });
    Object.entries(validationReport.solution_checks || {}).forEach(([lang, r]) => {
        if (!r.skipped && r.all_passed === false) failedLangs.add(lang);
    });
    if (validationReport.edge_case_checks?.any_crash) {
        failedLangs.add(validationReport.edge_case_checks.language_used || "python");
    }

    const currentSolutions = {};
    const currentTemplates = {};
    for (const lang of failedLangs) {
        currentSolutions[lang] = question.solution_code_per_lang?.[lang] || "";
        currentTemplates[lang] = question.language_templates?.[lang] || {};
    }

    // Detect empty-output root cause
    const emptyOutputLangs = [];
    Object.entries(validationReport.solution_checks || {}).forEach(([lang, r]) => {
        if (!r.skipped && r.all_passed === false) {
            const anyEmpty = (r.results || []).some(t => !t.got || t.got.trim() === "");
            if (anyEmpty) emptyOutputLangs.push(lang);
        }
    });
    const isEmptyOutput = emptyOutputLangs.length > 0;
    const sampleExpected = question.test_cases?.[0]?.expected_output || "";
    const sampleInput    = question.test_cases?.[0]?.input || "";
    const langList       = [...failedLangs];

    const diagnosis = isEmptyOutput ? `
╔══════════════════════════════════════════════════════════════╗
║  ROOT CAUSE: EMPTY OUTPUT FROM ALL SOLUTIONS                 ║
╚══════════════════════════════════════════════════════════════╝

The solutions output NOTHING ("") instead of the expected answer.
This always means the solution_code files are bare function definitions
with NO stdin reading and NO print/cout/printf/console.log statement.

Example of the WRONG pattern (what Groq currently generated):
  def solve(nums, target):
      ...
      return result     ← NO print, NO stdin reading

You MUST write COMPLETE STANDALONE PROGRAMS that:
  1. Read ALL input from stdin
  2. Call the solve function
  3. PRINT the result to stdout

SAMPLE TEST CASE:
  stdin input:    ${JSON.stringify(sampleInput)}
  expected output: ${JSON.stringify(sampleExpected)}

CORRECT TEMPLATES (copy and adapt for this specific problem):

━━━ PYTHON (complete file) ━━━
import sys

def solve(/* params */):
    # your algorithm here
    pass

data = sys.stdin.read().split()
# parse data into variables
result = solve(/* parsed vars */)
print(result)  # must output: ${sampleExpected}

━━━ C++ (complete file) ━━━
#include <bits/stdc++.h>
using namespace std;
int main() {
    // cin >> variables;
    // compute
    cout << result << endl;  // must output: ${sampleExpected}
    return 0;
}

━━━ JAVA (complete file, class MUST be named Solution) ━━━
import java.util.*;
public class Solution {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // int x = sc.nextInt(); etc
        // compute
        System.out.println(result);  // must output: ${sampleExpected}
    }
}

━━━ C (complete file) ━━━
#include <stdio.h>
int main() {
    // scanf(...);
    // compute
    printf(/* format */, result);  // must output: ${sampleExpected}
    return 0;
}

━━━ JAVASCRIPT (complete file) ━━━
process.stdin.resume();
process.stdin.setEncoding('utf8');
let input = '';
process.stdin.on('data', d => input += d);
process.stdin.on('end', () => {
    const lines = input.trim().split('\\n');
    // parse lines
    console.log(result);  // must output: ${sampleExpected}
});
` : `Fix the specific failures listed in VALIDATION FAILURES. Output must match expected_output exactly.`;

    return `You are an expert competitive programming engineer.

PROBLEM: ${question.title}
${question.description}

VALIDATION FAILURES:
${failureSummary}

${diagnosis}

TEST CASES (first 3):
${JSON.stringify(question.test_cases?.slice(0, 3) || [], null, 2)}

CURRENT CODE (what needs to be fixed):
${JSON.stringify({ solutions: currentSolutions }, null, 2)}

OUTPUT FORMAT RULES:
- Output format must EXACTLY match expected_output: ${JSON.stringify(sampleExpected)}
- No extra spaces, no extra newlines, no extra brackets unless in expected_output
- solution_code_per_lang files MUST be complete standalone executable programs
- Java class MUST be named "Solution"
- Do NOT output any markdown, no \`\`\` fences, no explanation text
- ONLY output a single JSON object

Respond with ONLY this JSON object (no other text):
{
  "fix_summary": "brief description of root cause and fix applied",
  "fixed_languages": [${langList.map(l => `"${l}"`).join(", ")}],
  "solution_code_per_lang": {
    ${langList.map(l => `"${l}": "COMPLETE standalone program — reads stdin, computes answer, prints to stdout"`).join(",\n    ")}
  },
  "language_templates": {
    ${langList.map(l => `"${l}": { "header": "I/O setup locked to student", "body": "function stub student fills", "footer": "print call locked to student" }`).join(",\n    ")}
  },
  "test_cases_patched": false,
  "test_cases": null
}`;
}

// ── Parse Response ─────────────────────────────

function parseGeminiResponse(rawText) {
    let cleaned = rawText.trim();
    if (cleaned.startsWith("```")) {
        cleaned = cleaned.replace(/^```[a-z]*\n?/, "").replace(/\n?```$/, "");
    }
    try {
        return JSON.parse(cleaned);
    } catch {
        const match = cleaned.match(/\{[\s\S]+\}/);
        if (match) return JSON.parse(match[0]);
        throw new Error("Auto-fix agent returned invalid JSON");
    }
}

// ── Main: Auto-Fix ────────────────────────────

/**
 * Analyzes a failed validation report and returns a patched question.
 *
 * @param {object} question         - Full question object
 * @param {object} validationReport - Report from coding-question-validator.service.js
 * @param {number} attemptNumber    - Which retry attempt (1-3)
 */
async function autoFixQuestion(question, validationReport, attemptNumber = 1) {
    const prompt = buildAutoFixPrompt(question, validationReport);

    let rawText;
    try {
        rawText = await generateText(prompt);
    } catch (err) {
        throw new Error(`Auto-fix AI error: ${err.message}`);
    }

    const fixResult = parseGeminiResponse(rawText);

    const patchedQuestion = {
        ...question,
        solution_code_per_lang: {
            ...question.solution_code_per_lang,
            ...(fixResult.solution_code_per_lang || {}),
        },
        language_templates: {
            ...question.language_templates,
            ...(fixResult.language_templates || {}),
        },
    };

    if (fixResult.test_cases_patched && Array.isArray(fixResult.test_cases)) {
        patchedQuestion.test_cases = fixResult.test_cases;
    }

    const fixDetails = {
        attempt:            attemptNumber,
        fix_summary:        fixResult.fix_summary || "Applied automated fixes",
        fixed_languages:    fixResult.fixed_languages || [],
        test_cases_patched: !!fixResult.test_cases_patched,
        timestamp:          new Date().toISOString(),
    };

    return { patchedQuestion, fixSummary: fixResult.fix_summary, fixDetails };
}

module.exports = { autoFixQuestion };
