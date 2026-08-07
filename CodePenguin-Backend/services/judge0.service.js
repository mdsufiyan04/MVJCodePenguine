/**
 * Judge0 API Client — Production-Ready
 *
 * - Languages fetched dynamically from Judge0 at startup (cached)
 * - All timeouts/limits configurable via env
 * - Retry logic with exponential backoff
 * - Works with both self-hosted and ce.judge0.com
 */

const fetch = require("node-fetch");

// ── Config (all from env, no hardcoded values) ──

const config = {
    baseUrl: process.env.JUDGE0_BASE_URL,
    apiKey: process.env.JUDGE0_API_KEY || "",
    authHeader: process.env.JUDGE0_AUTH_HEADER || "X-Auth-Token",

    // Polling config
    pollMaxAttempts: parseInt(process.env.JUDGE0_POLL_MAX_ATTEMPTS) || 30,
    pollIntervalMs: parseInt(process.env.JUDGE0_POLL_INTERVAL_MS) || 1500,
    pollBackoffMultiplier: parseFloat(process.env.JUDGE0_POLL_BACKOFF) || 1.2,

    // Retry config for API calls
    retryAttempts: parseInt(process.env.JUDGE0_RETRY_ATTEMPTS) || 3,
    retryDelayMs: parseInt(process.env.JUDGE0_RETRY_DELAY_MS) || 500,

    // Request timeout
    requestTimeoutMs: parseInt(process.env.JUDGE0_REQUEST_TIMEOUT_MS) || 10000,
};

// ── Dynamic Language Cache ──────────────────────

let languageCache = null;   // { id -> { id, name } }
let languageLookup = null;  // { lowercaseName -> id }
let cacheTimestamp = 0;
const CACHE_TTL_MS = parseInt(process.env.JUDGE0_LANGUAGE_CACHE_TTL_MS) || 3600000; // 1 hour

/**
 * Fetch all active languages from Judge0 and build lookup maps.
 * Results are cached for CACHE_TTL_MS.
 */
async function loadLanguages() {
    const now = Date.now();

    // Return cache if still valid
    if (languageCache && (now - cacheTimestamp) < CACHE_TTL_MS) {
        return languageCache;
    }

    try {
        const languages = await judge0Fetch("/languages/");

        languageCache = {};
        languageLookup = {};

        for (const lang of languages) {
            languageCache[lang.id] = { id: lang.id, name: lang.name };

            // Build flexible lookup: "Python (3.8.1)" → python, python3, etc.
            const fullName = lang.name.toLowerCase();
            const baseName = fullName.split("(")[0].trim().replace(/\s+/g, "");

            languageLookup[baseName] = lang.id;
            languageLookup[fullName] = lang.id;

            // Common aliases
            if (baseName.startsWith("python")) {
                languageLookup["python"] = lang.id;
                languageLookup["python3"] = lang.id;
                languageLookup["py"] = lang.id;
            }
            if (baseName === "javascript" || fullName.includes("node")) {
                languageLookup["javascript"] = lang.id;
                languageLookup["js"] = lang.id;
                languageLookup["node"] = lang.id;
            }
            if (baseName === "typescript") {
                languageLookup["typescript"] = lang.id;
                languageLookup["ts"] = lang.id;
            }
            if (baseName.startsWith("c++") || baseName.startsWith("cpp") || fullName.includes("c++")) {
                languageLookup["cpp"] = lang.id;
                languageLookup["c++"] = lang.id;
            }
            if (baseName === "c" || (fullName.includes("c (") && !fullName.includes("c++"))) {
                languageLookup["c"] = lang.id;
            }
            if (baseName.startsWith("java") && !baseName.includes("javascript")) {
                languageLookup["java"] = lang.id;
            }
            if (baseName.startsWith("c#") || baseName.startsWith("csharp")) {
                languageLookup["csharp"] = lang.id;
                languageLookup["c#"] = lang.id;
            }
            if (baseName.startsWith("go")) languageLookup["go"] = lang.id;
            if (baseName.startsWith("rust")) languageLookup["rust"] = lang.id;
            if (baseName.startsWith("ruby")) languageLookup["ruby"] = lang.id;
            if (baseName.startsWith("kotlin")) languageLookup["kotlin"] = lang.id;
            if (baseName.startsWith("swift")) languageLookup["swift"] = lang.id;
            if (baseName.startsWith("sql") || fullName.includes("sql")) {
                languageLookup["sql"] = lang.id;
            }
        }

        cacheTimestamp = now;
        console.log(`📋 Judge0: loaded ${languages.length} languages from ${config.baseUrl}`);

        return languageCache;
    } catch (err) {
        console.error("⚠️  Judge0: failed to fetch languages:", err.message);

        // If cache exists but is stale, use it anyway
        if (languageCache) {
            console.log("   Using stale language cache as fallback");
            return languageCache;
        }

        throw new Error("Judge0 languages unavailable and no cache exists");
    }
}

/**
 * Get Judge0 language_id from language name.
 * Fetches from Judge0 dynamically if cache is empty.
 */
async function getLanguageId(language) {
    if (!languageLookup) {
        await loadLanguages();
    }
    return languageLookup[language.toLowerCase()] || null;
}

/**
 * Get all supported languages (from Judge0, cached).
 */
async function getSupportedLanguages() {
    const cache = await loadLanguages();
    return Object.values(cache);
}

// ── HTTP Helper with Retry ──────────────────────

async function judge0Fetch(path, options = {}) {
    const url = `${config.baseUrl}${path}`;
    const headers = {
        "Content-Type": "application/json",
        ...options.headers,
    };

    // Add auth if configured
    if (config.apiKey) {
        headers[config.authHeader] = config.apiKey;
    }

    let lastError;

    for (let attempt = 1; attempt <= config.retryAttempts; attempt++) {
        try {
            const controller = new AbortController();
            const timeout = setTimeout(
                () => controller.abort(),
                config.requestTimeoutMs
            );

            const response = await fetch(url, {
                ...options,
                headers,
                signal: controller.signal,
            });

            clearTimeout(timeout);

            if (response.status === 503) {
                // Service unavailable — queue full, retry
                const text = await response.text();
                throw new Error(`Judge0 queue full (503): ${text}`);
            }

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`Judge0 API error (${response.status}): ${text}`);
            }

            return response.json();
        } catch (err) {
            lastError = err;

            if (attempt < config.retryAttempts) {
                const delay = config.retryDelayMs * Math.pow(2, attempt - 1);
                console.log(
                    `⚠️  Judge0 request failed (attempt ${attempt}/${config.retryAttempts}), retrying in ${delay}ms...`
                );
                await new Promise((r) => setTimeout(r, delay));
            }
        }
    }

    throw lastError;
}

// ── Submission APIs ─────────────────────────────

/**
 * Submit a single program to Judge0.
 * Returns { token } for polling.
 */
async function createSubmission({
    sourceCode,
    languageId,
    stdin,
    expectedOutput,
    cpuTimeLimit,
    memoryLimit,
}) {
    const body = {
        source_code: sourceCode,
        language_id: languageId,
        stdin: stdin || "",
        expected_output: expectedOutput || null,
    };

    if (cpuTimeLimit) body.cpu_time_limit = cpuTimeLimit;
    if (memoryLimit) body.memory_limit = memoryLimit;

    return judge0Fetch("/submissions?base64_encoded=false&wait=false", {
        method: "POST",
        body: JSON.stringify(body),
    });
}

/**
 * Submit a batch of programs to Judge0.
 * Returns array of { token }.
 */
async function createBatchSubmission(submissions) {
    const body = {
        submissions: submissions.map((s) => ({
            source_code: s.sourceCode,
            language_id: s.languageId,
            stdin: s.stdin || "",
            expected_output: s.expectedOutput || null,
            cpu_time_limit: s.cpuTimeLimit || null,
            memory_limit: s.memoryLimit || null,
        })),
    };

    return judge0Fetch("/submissions/batch?base64_encoded=false", {
        method: "POST",
        body: JSON.stringify(body),
    });
}

/**
 * Get submission result by token.
 */
async function getSubmission(token) {
    return judge0Fetch(
        `/submissions/${token}?base64_encoded=false&fields=token,stdout,stderr,status_id,status,time,memory,compile_output,message,exit_code`
    );
}

/**
 * Get batch submission results by tokens.
 */
async function getBatchSubmissions(tokens) {
    const tokenStr = tokens.join(",");
    return judge0Fetch(
        `/submissions/batch?tokens=${tokenStr}&base64_encoded=false&fields=token,stdout,stderr,status_id,status,time,memory,compile_output,message`
    );
}

// ── Status Mapping ──────────────────────────────

// Judge0 status_id mapping — these IDs are part of Judge0's protocol spec
// and remain constant across all Judge0 instances
const STATUS_MAP = {
    1: "queued",
    2: "processing",
    3: "accepted",
    4: "wrong_answer",
    5: "time_limit_exceeded",
    6: "compilation_error",
    7: "runtime_error",
    8: "runtime_error",
    9: "runtime_error",
    10: "runtime_error",
    11: "runtime_error",
    12: "runtime_error",
    13: "internal_error",
    14: "internal_error",
};

function mapJudge0Status(statusId) {
    return STATUS_MAP[statusId] || "internal_error";
}

function isFinished(statusId) {
    return statusId !== 1 && statusId !== 2;
}

/**
 * Poll a submission until finished, with exponential backoff.
 */
async function pollSubmission(token) {
    let delay = config.pollIntervalMs;

    for (let i = 0; i < config.pollMaxAttempts; i++) {
        const result = await getSubmission(token);
        if (isFinished(result.status?.id || result.status_id)) {
            return result;
        }
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * config.pollBackoffMultiplier, 10000);
    }

    throw new Error(
        `Submission ${token} timed out after ${config.pollMaxAttempts} attempts`
    );
}

/**
 * Poll all tokens in a batch until all are finished.
 */
async function pollBatchSubmissions(tokens) {
    let delay = config.pollIntervalMs;

    for (let i = 0; i < config.pollMaxAttempts; i++) {
        const results = await getBatchSubmissions(tokens);
        const submissions = results.submissions || results;

        const allFinished = submissions.every((s) =>
            isFinished(s.status?.id || s.status_id)
        );

        if (allFinished) return submissions;
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * config.pollBackoffMultiplier, 10000);
    }

    throw new Error(
        `Batch timed out after ${config.pollMaxAttempts} poll attempts`
    );
}

/**
 * Initialize — warm the language cache on startup.
 */
async function initialize() {
    try {
        await loadLanguages();
    } catch (err) {
        console.error("⚠️  Judge0 init failed (will retry on first request):", err.message);
    }
}

module.exports = {
    initialize,
    getLanguageId,
    getSupportedLanguages,
    createSubmission,
    createBatchSubmission,
    getSubmission,
    getBatchSubmissions,
    pollSubmission,
    pollBatchSubmissions,
    mapJudge0Status,
    isFinished,
    config,
};

