/**
 * org-db-manager.js
 *
 * Manages per-org PostgreSQL connection pools.
 * Each approved org has its own Neon project with a unique connection string
 * stored in the global DB (organizations.db_connection_string).
 *
 * Pool cache: Map<orgId, pg.Pool>
 * - First request per org: fetch connection string → create pool → cache it
 * - All subsequent requests: instant pool retrieval from cache
 * - Server restart: cache repopulates lazily on demand
 *
 * Replaces: config/schema-manager.js (schema-based isolation is deprecated)
 */

const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
const https = require("https");

// ── Pool Cache ────────────────────────────────
// orgId (UUID string) → pg.Pool
const poolCache = new Map();

/**
 * Get (or create) a connection pool for a given org.
 *
 * @param {object} org - Must have { id, db_connection_string }
 * @returns {pg.Pool}
 */
function getOrgPool(org) {
    if (!org || !org.db_connection_string) {
        throw new Error(`Org ${org?.id} has no db_connection_string. Has it been provisioned?`);
    }

    if (!poolCache.has(org.id)) {
        const pool = new Pool({
            connectionString: org.db_connection_string,
            max: 10,
            idleTimeoutMillis: 10000,          // drop idle before Neon kills them
            connectionTimeoutMillis: 10000,    // 10s for cold-start
            ssl: { rejectUnauthorized: false },
        });

        // Set IST timezone so now() matches stored IST timestamps
        pool.on("connect", (client) => {
            client.query("SET timezone = 'Asia/Kolkata'");
        });

        // Log pool errors (don't crash the server)
        pool.on("error", (err) => {
            console.error(`❌ Org pool error [${org.id}]:`, err.message);
        });

        poolCache.set(org.id, pool);
        console.log(`🔌 Created pool for org: ${org.id}`);
    }

    return poolCache.get(org.id);
}

/**
 * Remove and close a pool for a given org.
 * Call this when an org is deactivated.
 *
 * @param {string} orgId
 */
async function closeOrgPool(orgId) {
    if (poolCache.has(orgId)) {
        const pool = poolCache.get(orgId);
        await pool.end();
        poolCache.delete(orgId);
        console.log(`🔌 Closed pool for org: ${orgId}`);
    }
}

/**
 * Close all org pools. Call on graceful server shutdown.
 */
async function closeAllPools() {
    const ids = [...poolCache.keys()];
    await Promise.all(ids.map(closeOrgPool));
    console.log("🔌 All org pools closed.");
}

/**
 * Provision a new org's database by running the org DB template SQL.
 * Called once when platform admin approves an org registration.
 *
 * @param {string} connectionString - The new org's Neon DB connection string
 */
async function provisionOrgDb(connectionString) {
    const templatePath = path.join(__dirname, "../migrations/002_org_db_template.sql");
    const sql = fs.readFileSync(templatePath, "utf8");

    const tempPool = new Pool({
        connectionString,
        ssl: { rejectUnauthorized: false },
    });

    try {
        await tempPool.query(sql);
        console.log("✅ Org DB provisioned (base schema)");
    } finally {
        await tempPool.end();
    }

    // Run all incremental migrations (003+)
    const { runOrgMigrations } = require("./org-migrator");
    console.log("📦 Running incremental migrations...");
    const result = await runOrgMigrations(connectionString, "new-org");
    console.log(`✅ Migrations complete: ${result.applied.length} applied, ${result.errors.length} errors`);
}

/**
 * Get pool cache stats (for health checks / admin dashboards).
 */
function getPoolStats() {
    const stats = {};
    for (const [orgId, pool] of poolCache.entries()) {
        stats[orgId] = {
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
            waitingCount: pool.waitingCount,
        };
    }
    return stats;
}

/**
 * Create a new Neon project via the Neon Management API.
 * Called automatically when platform admin approves an org.
 *
 * @param {string} orgName  - Human-readable org name (used as project name)
 * @param {string} orgSlug  - Used as the database name inside the project
 * @returns {{ connectionString: string, projectId: string }}
 */
async function createNeonProject(orgName, orgSlug) {
    const apiKey = process.env.NEON_API_KEY;
    if (!apiKey) throw new Error("NEON_API_KEY is not set in environment");

    const neonOrgId = process.env.NEON_ORG_ID;
    if (!neonOrgId) throw new Error("NEON_ORG_ID is not set in environment");

    const body = JSON.stringify({
        project: {
            name: `codepenguin_${orgSlug}`,
            region_id: "aws-ap-southeast-1",   // same region as your global DB
            pg_version: 16,
            org_id: neonOrgId,                 // associate with Neon org
        },
    });

    // Use standard projects endpoint (org_id is in the body)
    const apiPath = `/api/v2/projects`;

    // Call Neon API to create the project
    const projectData = await new Promise((resolve, reject) => {
        const req = https.request(
            {
                hostname: "console.neon.tech",
                path: apiPath,
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`,
                    "Content-Length": Buffer.byteLength(body),
                },
            },
            (res) => {
                let data = "";
                res.on("data", (chunk) => (data += chunk));
                res.on("end", () => {
                    try {
                        const parsed = JSON.parse(data);
                        if (res.statusCode >= 400) {
                            reject(new Error(`Neon API error ${res.statusCode}: ${parsed.message || data}`));
                        } else {
                            resolve(parsed);
                        }
                    } catch (e) {
                        reject(new Error("Failed to parse Neon API response"));
                    }
                });
            }
        );
        req.on("error", reject);
        req.write(body);
        req.end();
    });

    const projectId = projectData.project.id;

    // Neon returns a connection_uris array — grab the pooler URL
    const connectionString = projectData.connection_uris?.[0]?.connection_uri
        || projectData.project?.connection_string;

    if (!connectionString) {
        throw new Error(`Neon project ${projectId} created but no connection string returned`);
    }

    console.log(`✅ Neon project created: ${projectId} for org: ${orgSlug}`);
    return { connectionString, projectId };
}

module.exports = {
    getOrgPool,
    closeOrgPool,
    closeAllPools,
    provisionOrgDb,
    createNeonProject,
    getPoolStats,
};
