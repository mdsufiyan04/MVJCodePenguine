/**
 * coding-question-ai-import.service.js
 *
 * AI-powered coding question ingestion pipeline.
 *
 * Given a screenshot (base64 image) or a URL pointing to an existing
 * coding problem, this service:
 *   1. Extracts the problem details via Gemini Vision / text analysis
 *   2. Rephrases the title and description to be original (copyright protection)
 *   3. Generates 10+ diverse test cases (visible samples + hidden edge cases)
 *   4. Generates language templates (header / body / footer) for all 5 languages
 *   5. Generates complete reference solutions for all 5 languages
 *
 * Returns a structured object ready to pre-fill the DevPortal form.
 * Nothing is saved to the DB here — the caller handles persistence after validation.
 */

const { GoogleGenerativeAI } = require("@google/generative-ai");
const axios = require("axios");
const { generateText } = require("./ai-client.service");

// ── Constants ────────────────────────────────
const SUPPORTED_LANGUAGES = ["python", "cpp", "java", "c", "javascript"];

// Judge0 language IDs for the 5 supported languages
const LANGUAGE_IDS = {
    c:          75,
    cpp:        76,
    java:       62,
    python:     71,
    javascript: 93,
};

// Default I/O boilerplate per language (used if Gemini doesn't generate one)
const DEFAULT_TEMPLATES = {
    python: {
        header: "import sys\ninput = sys.stdin.readline\n\n",
        body:   "def solve():\n    # Write your solution here\n    pass\n\n",
        footer: "if __name__ == '__main__':\n    solve()\n",
    },
    cpp: {
        header: "#include <bits/stdc++.h>\nusing namespace std;\n\n",
        body:   "int main() {\n    // Write your solution here\n    return 0;\n}\n",
        footer: "",
    },
    java: {
        header: "import java.util.*;\nimport java.io.*;\n\npublic class Solution {\n",
        body:   "    public static void main(String[] args) throws Exception {\n        Scanner sc = new Scanner(System.in);\n        // Write your solution here\n    }\n",
        footer: "}\n",
    },
    c: {
        header: "#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\n",
        body:   "int main() {\n    // Write your solution here\n    return 0;\n}\n",
        footer: "",
    },
    javascript: {
        header: "const lines = [];\nprocess.stdin.on('data', d => lines.push(...d.toString().split('\\n')));\nprocess.stdin.on('end', () => {\n    let idx = 0;\n    const input = () => lines[idx++]?.trim() || '';\n\n",
        body:   "    // Write your solution here\n\n",
        footer: "});\n",
    },
};


// ── Prompt Builder ───────────────────────────

function buildExtractionPrompt(problemText) {
    return `You are a competitive programming expert and question designer.

Analyze the following coding problem and return a structured JSON response.

PROBLEM SOURCE:
"""
${problemText}
"""

Your tasks:
1. Extract the core algorithm and problem structure
2. Create a COMPLETELY ORIGINAL version with a new title and reworded description that avoids any copyright issues while keeping the same algorithmic challenge
3. Generate comprehensive test cases including edge cases
4. Generate complete, working code templates and solutions for all 5 languages

CRITICAL RULES — READ CAREFULLY:
- The title MUST be uniquely phrased — do NOT use the original title
- The description must be reworded in your own words — same problem, different story/context
- Test cases MUST include edge cases: empty input, single element, maximum constraints, negative numbers (if applicable)

STDIN/STDOUT IS MANDATORY — THIS IS THE MOST IMPORTANT RULE:
- ALL solutions MUST read ALL input from stdin and print ALL output to stdout
- Do NOT write LeetCode-style function-only code (e.g. "def twoSum(nums, target): return...")
- Do NOT write solutions that define functions without calling them and printing results
- EVERY solution file must have a main entry point that reads stdin, calls the solution, and PRINTS the result
- Output must match test_cases[].expected_output EXACTLY (including spacing, newlines, brackets if any)
- Example: if expected_output is "[0, 1]", the solution must print exactly "[0, 1]" to stdout
- Example: if expected_output is "0 1", the solution must print exactly "0 1" to stdout
- Choose ONE consistent output format and use it in BOTH test cases AND solutions

PER LANGUAGE stdin/stdout requirements:
- Python: use input() to read, print() to output — NO bare function returns
- C++: use cin for input, cout for output — int main() required
- Java: use Scanner for input, System.out.println for output — public class Solution with main()
- C: use scanf for input, printf for output — int main() required
- JavaScript: read ALL stdin then process — use process.stdin and console.log

language_templates structure:
- header and footer: LOCKED (students cannot edit) — put I/O boilerplate here
- body: EDITABLE — put only the function stub/logic the student fills in

Respond ONLY with valid JSON matching this EXACT schema:

{
  "title": "string — new original title (NOT the source title)",
  "description": "string — full problem statement in markdown, reworded from original",
  "difficulty": "easy|medium|hard",
  "tags": ["array", "of", "topic", "tags"],
  "constraints": "string — formal constraints like '1 ≤ N ≤ 10^5, 1 ≤ arr[i] ≤ 10^9'",
  "input_format": "string — prose description of input format",
  "output_format": "string — prose description of expected output format",
  "default_marks": 10,
  "cpu_time_limit": 2.0,
  "memory_limit": 262144,
  "test_cases": [
    {
      "input": "string — exact stdin content",
      "expected_output": "string — exact expected stdout",
      "is_hidden": false,
      "explanation": "string — explanation for visible samples, null for hidden"
    }
  ],
  "language_templates": {
    "python":     { "header": "string", "body": "string", "footer": "string" },
    "cpp":        { "header": "string", "body": "string", "footer": "string" },
    "java":       { "header": "string", "body": "string", "footer": "string" },
    "c":          { "header": "string", "body": "string", "footer": "string" },
    "javascript": { "header": "string", "body": "string", "footer": "string" }
  },
  "solution_code_per_lang": {
    "python":     "string — complete runnable solution (not inside template, standalone)",
    "cpp":        "string — complete runnable solution",
    "java":       "string — complete runnable solution with class Solution",
    "c":          "string — complete runnable solution",
    "javascript": "string — complete runnable solution using readline or process.stdin"
  },
  "copyright_analysis": {
    "original_title": "string — what the source problem appears to be called",
    "source_platform": "string — e.g. LeetCode, HackerRank, Codeforces, or Unknown",
    "risk_score": 0,
    "notes": "string"
  }
}

Requirements for test_cases:
- Include at minimum: 2 visible samples (is_hidden: false) with explanations
- Include at minimum: 8 hidden test cases (is_hidden: true) covering:
  * Minimum input / single element
  * Maximum constraints (large N)
  * All same values
  * Already sorted / reverse sorted (if applicable)
  * Empty or zero values (if applicable)
  * Random mid-size inputs

Respond with ONLY the JSON object. No markdown code blocks. No explanation text.`;
}

// ── URL Fetcher ──────────────────────────────

/**
 * Extract LeetCode problem slug from URL.
 * e.g. https://leetcode.com/problems/two-sum/ → "two-sum"
 */
function extractLeetCodeSlug(url) {
    const match = url.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
    return match ? match[1] : null;
}

/**
 * Fetch LeetCode problem via their public GraphQL API.
 * Avoids HTML scraping which LeetCode blocks with 403.
 */
async function fetchLeetCodeProblem(slug) {
    const query = `
        query questionData($titleSlug: String!) {
            question(titleSlug: $titleSlug) {
                title
                content
                difficulty
                topicTags { name }
                hints
                exampleTestcases
                sampleTestCase
                metaData
                stats
            }
        }
    `;

    const response = await axios.post(
        "https://leetcode.com/graphql",
        { query, variables: { titleSlug: slug } },
        {
            timeout: 15000,
            headers: {
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
                "Referer": `https://leetcode.com/problems/${slug}/`,
                "Origin": "https://leetcode.com",
                "Accept": "application/json",
            },
        }
    );

    const question = response.data?.data?.question;
    if (!question) {
        throw new Error("Problem not found on LeetCode");
    }

    // Strip HTML from content
    const cleanContent = (question.content || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .replace(/\s{3,}/g, "\n\n")
        .trim();

    const tags = (question.topicTags || []).map(t => t.name).join(", ");
    const hints = (question.hints || []).join("\n");

    return `
Title: ${question.title}
Difficulty: ${question.difficulty}
Tags: ${tags}

Problem Description:
${cleanContent}

${question.exampleTestcases ? `Example Test Cases:\n${question.exampleTestcases}` : ""}

${hints ? `Hints:\n${hints}` : ""}
`.trim().slice(0, 8000);
}

async function fetchUrlContent(url) {
    try {
        // ── LeetCode: use GraphQL API ──────────────
        const leetcodeSlug = extractLeetCodeSlug(url);
        if (leetcodeSlug) {
            return await fetchLeetCodeProblem(leetcodeSlug);
        }

        // ── Other platforms: browser-like scraping ──
        const response = await axios.get(url, {
            timeout: 12000,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
                "Accept-Encoding": "gzip, deflate, br",
                "Cache-Control": "no-cache",
                "Pragma": "no-cache",
                "Sec-Fetch-Dest": "document",
                "Sec-Fetch-Mode": "navigate",
                "Sec-Fetch-Site": "none",
                "Upgrade-Insecure-Requests": "1",
            },
            maxRedirects: 5,
        });

        let text = response.data;

        // Strip HTML tags and extract meaningful text
        if (typeof text === "string" && text.includes("<html")) {
            text = text
                .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
                .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
                .replace(/<[^>]+>/g, " ")
                .replace(/&nbsp;/g, " ")
                .replace(/\s{3,}/g, "\n\n")
                .trim();
        }

        return text.slice(0, 8000);
    } catch (err) {
        throw {
            status: 400,
            message: `Could not fetch URL content: ${err.message}. Try pasting the problem text directly or uploading a screenshot.`,
        };
    }
}

// ── Parse Gemini JSON Response ───────────────

function parseGeminiResponse(rawText) {
    // Strip any accidental markdown code fences
    let cleaned = rawText.trim();
    if (cleaned.startsWith("```")) {
        cleaned = cleaned.replace(/^```[a-z]*\n?/, "").replace(/\n?```$/, "");
    }

    try {
        return JSON.parse(cleaned);
    } catch {
        // Try to extract JSON from within broader text
        const match = cleaned.match(/\{[\s\S]+\}/);
        if (match) {
            return JSON.parse(match[0]);
        }
        throw new Error("Gemini returned invalid JSON. Try again or use manual entry.");
    }
}

// ── Fill Missing Templates ───────────────────

function fillMissingTemplates(languageTemplates) {
    const result = {};
    for (const lang of SUPPORTED_LANGUAGES) {
        result[lang] = languageTemplates?.[lang] || DEFAULT_TEMPLATES[lang];
    }
    return result;
}

// ── Main: Import from Screenshot ─────────────

/**
 * Process a base64-encoded screenshot image through Gemini Vision.
 *
 * @param {string} base64Image - Base64 encoded image (without data: prefix)
 * @param {string} mimeType    - e.g. "image/png" or "image/jpeg"
 * @returns {object}           - Structured question object ready for form pre-fill
 */
async function importFromScreenshot(base64Image, mimeType = "image/png") {
    // Vision is Gemini-only — Bedrock/Groq don't support image input
    const { GoogleGenerativeAI } = require("@google/generative-ai");
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY is required for screenshot import");
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

    const prompt = buildExtractionPrompt("[Analyze the coding problem in this image]");

    const result = await model.generateContent([
        { inlineData: { data: base64Image, mimeType } },
        { text: prompt },
    ]);

    const rawText = result.response.text();
    const parsed = parseGeminiResponse(rawText);
    return normalizeImportedQuestion(parsed);
}

// ── Main: Import from URL ────────────────────

/**
 * Fetch a URL and process its content through Gemini.
 *
 * @param {string} url - URL to a coding problem (LeetCode, HackerRank, etc.)
 * @returns {object}   - Structured question object ready for form pre-fill
 */
async function importFromUrl(url) {
    const pageText = await fetchUrlContent(url);
    return importFromText(pageText);
}

// ── Main: Import from Pasted Text ────────────

/**
 * Process raw pasted problem text through Gemini.
 *
 * @param {string} text - Raw problem text/description
 * @returns {object}    - Structured question object ready for form pre-fill
 */
async function importFromText(text) {
    const prompt = buildExtractionPrompt(text);
    const rawText = await generateText(prompt);
    const parsed = parseGeminiResponse(rawText);
    return normalizeImportedQuestion(parsed);
}

// ── Normalize Output ─────────────────────────

function normalizeImportedQuestion(parsed) {
    return {
        // Core fields
        title:           parsed.title || "Untitled Problem",
        description:     parsed.description || "",
        difficulty:      ["easy", "medium", "hard"].includes(parsed.difficulty)
                             ? parsed.difficulty : "medium",
        tags:            Array.isArray(parsed.tags) ? parsed.tags : [],
        default_marks:   parsed.default_marks || 10,
        cpu_time_limit:  parsed.cpu_time_limit || 5.0,
        memory_limit:    parsed.memory_limit || 262144,

        // Problem details
        constraints:     parsed.constraints || "",
        input_format:    parsed.input_format || "",
        output_format:   parsed.output_format || "",

        // Test cases — ensure at least 2 are non-hidden
        test_cases: ensureVisibleSamples(parsed.test_cases || []),

        // Templates with fallback to defaults
        language_templates:    fillMissingTemplates(parsed.language_templates),
        solution_code_per_lang: parsed.solution_code_per_lang || {},

        // Metadata for the admin UI
        ai_import_meta: {
            source_analysis:  parsed.copyright_analysis || null,
            generated:        true,
            generated_at:     new Date().toISOString(),
        },
    };
}

function ensureVisibleSamples(testCases) {
    if (!Array.isArray(testCases)) return [];

    const visible = testCases.filter(tc => !tc.is_hidden);
    const hidden  = testCases.filter(tc => tc.is_hidden);

    // If Gemini made all hidden, force first 2 to be visible
    if (visible.length === 0 && hidden.length > 0) {
        hidden[0].is_hidden = false;
        hidden[0].explanation = hidden[0].explanation || "Sample test case";
        if (hidden.length > 1) {
            hidden[1].is_hidden = false;
            hidden[1].explanation = hidden[1].explanation || "Sample test case";
        }
    }

    return [...testCases];
}

module.exports = {
    importFromScreenshot,
    importFromUrl,
    importFromText,
    SUPPORTED_LANGUAGES,
    LANGUAGE_IDS,
    DEFAULT_TEMPLATES,
};

