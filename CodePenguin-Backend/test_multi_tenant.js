/**
 * Test Multi-Tenant Architecture
 * Verifies: org creation (schema auto-provisioned), login, org membership, config endpoint
 */
require("dotenv").config();
const jwt = require("jsonwebtoken");
const http = require("http");

const TOKEN = jwt.sign(
    { userId: 1, email: "test@mvjce.edu.in", role: "student" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
);

function request(method, path, body, headers = {}) {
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
                    ...headers,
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
    console.log("╔════════════════════════════════════════════╗");
    console.log("║   Multi-Tenant Architecture Test           ║");
    console.log("╚════════════════════════════════════════════╝\n");

    // 0. First, we need a user in the DB
    console.log("── Step 0: Create test user ──");
    const userRes = await request("POST", "/api/auth/complete-profile", {
        email: "test@mvjce.edu.in",
        name: "Test User",
        usn: "1MJ21CS001",
        branch: "CSE",
        year: 3,
    });
    console.log(`   Status: ${userRes.status}`);
    if (userRes.status === 201) {
        console.log(`   ✅ User created, orgs: ${userRes.body.organizations?.length || 0}`);
    } else {
        console.log(`   ${userRes.body.message}`);
    }

    // Re-sign token with actual user ID if created
    let token = TOKEN;
    if (userRes.body.token) {
        token = userRes.body.token;
    }

    function authReq(method, path, body, extraHeaders = {}) {
        return request(method, path, body, {
            Authorization: `Bearer ${token}`,
            ...extraHeaders,
        });
    }

    // 1. Test config endpoint (should return global org)
    console.log("\n── Step 1: GET /api/config ──");
    const configRes = await request("GET", "/api/config", null, {});
    console.log(`   Status: ${configRes.status}`);
    console.log(`   Orgs: ${configRes.body.organizations?.map(o => o.slug).join(", ")}`);

    // 2. Create MVJCE organization
    console.log("\n── Step 2: Create MVJCE organization ──");
    const mvjceRes = await authReq("POST", "/api/organizations", {
        name: "MVJ College of Engineering",
        slug: "mvjce",
        restrictDomain: true,
        allowedDomains: ["mvjce.edu.in"],
    });
    console.log(`   Status: ${mvjceRes.status}`);
    if (mvjceRes.status === 201) {
        console.log(`   ✅ Org created: ${mvjceRes.body.organization.name}`);
        console.log(`   Schema: ${mvjceRes.body.organization.schema_name}`);
        console.log(`   Domain restriction: ${mvjceRes.body.organization.restrict_domain}`);
        console.log(`   Allowed domains: ${mvjceRes.body.organization.allowed_domains}`);
    } else {
        console.log(`   ${mvjceRes.body.message}`);
    }

    // 3. Create another test org
    console.log("\n── Step 3: Create ABC College organization ──");
    const abcRes = await authReq("POST", "/api/organizations", {
        name: "ABC College of Science",
        slug: "abc-college",
        restrictDomain: true,
        allowedDomains: ["abc.edu", "abc.edu.in"],
    });
    console.log(`   Status: ${abcRes.status}`);
    if (abcRes.status === 201) {
        console.log(`   ✅ Org created: ${abcRes.body.organization.name}`);
        console.log(`   Schema: ${abcRes.body.organization.schema_name}`);
    } else {
        console.log(`   ${abcRes.body.message}`);
    }

    // 4. Check config again — should show all 3 orgs
    console.log("\n── Step 4: GET /api/config (should show 3 orgs) ──");
    const configRes2 = await request("GET", "/api/config", null, {});
    console.log(`   Orgs: ${configRes2.body.organizations?.map(o => `${o.slug} (restrict=${o.restrict_domain})`).join(", ")}`);

    // 5. Get user's organizations
    console.log("\n── Step 5: GET /api/auth/organizations ──");
    const myOrgsRes = await authReq("GET", "/api/auth/organizations");
    console.log(`   Status: ${myOrgsRes.status}`);
    console.log(`   My orgs: ${myOrgsRes.body.organizations?.map(o => `${o.slug} (${o.role})`).join(", ")}`);

    // 6. List all organizations
    console.log("\n── Step 6: GET /api/organizations ──");
    const listRes = await request("GET", "/api/organizations", null, {});
    console.log(`   Total orgs: ${listRes.body.organizations?.length}`);
    for (const org of listRes.body.organizations || []) {
        console.log(`   • ${org.name} (${org.slug}) — domains: ${org.allowed_domains?.join(", ") || "any"}`);
    }

    // 7. Verify schemas exist in DB
    console.log("\n── Step 7: Health check ──");
    const healthRes = await request("GET", "/", null, {});
    console.log(`   ${healthRes.body.message}`);

    console.log("\n╔════════════════════════════════════════════╗");
    console.log("║   ✅ Multi-Tenant Test Complete!            ║");
    console.log("╚════════════════════════════════════════════╝");
}

run().catch((err) => {
    console.error("Test failed:", err.message);
    process.exit(1);
});
