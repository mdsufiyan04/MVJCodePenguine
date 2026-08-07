/**
 * context.middleware.js — Layer 1 (SaaS Subdomain Router)
 *
 * Runs on EVERY request. Parses the hostname to extract environment
 * and organization slug, then validates the org against the global DB.
 *
 * Attaches to req:
 *   req.env          — 'prod' | 'beta'
 *   req.orgId        — UUID of the org (null if global/API context)
 *   req.org          — Full org row from global DB (null if global/API context)
 *   req.organization — Alias for req.org (backwards compat)
 *   req.orgPool      — pg.Pool for the org's DB (null if global context)
 *   req.orgType      — 'college' | 'company' | null
 *   req.isPlatformAdminPortal — true if subdomain is 'admin'
 *
 * ─── Routing Table ────────────────────────────────────────────
 *
 *   beta-api.codepenguin.tech       → API backend: env=beta, resolves org from x-org-slug header
 *   api.codepenguin.tech            → API backend: env=prod, resolves org from x-org-slug header
 *   codepenguin.tech                → env=prod, org=null  (landing)
 *   mvjce.codepenguin.tech          → env=prod, org=mvjce
 *   mvjce.beta.codepenguin.tech     → env=beta, org=mvjce  (actual deployed format)
 *   beta.mvjce.codepenguin.tech     → env=beta, org=mvjce  (alt format, also supported)
 *   admin.codepenguin.tech          → platform admin portal
 *   abc.codepenguin.tech            → 404 if not in DB
 *
 *   Local dev (lvh.me / localhost) follows the same pattern.
 */

const globalPool = require("../config/db");
const { getOrgPool } = require("../config/org-db-manager");

// ─── Known base domains ────────────────────────────────────────
const BASE_DOMAINS = ["codepenguin.tech", "codepenguin.com", "lvh.me", "localhost"];

/**
 * Parse sub-domain parts from a hostname.
 *
 * Given  "beta.mvjce.codepenguin.tech"
 * Returns { subdomains: ["beta", "mvjce"], baseDomain: "codepenguin.tech" }
 *
 * Given  "codepenguin.tech"
 * Returns { subdomains: [], baseDomain: "codepenguin.tech" }
 *
 * Returns null for unknown base domains.
 */
function parseHost(host) {
  if (!host) return null;

  // Strip port
  const hostname = host.split(":")[0];

  for (const base of BASE_DOMAINS) {
    if (hostname === base) {
      return { subdomains: [], baseDomain: base };
    }
    if (hostname.endsWith(`.${base}`)) {
      const prefix = hostname.slice(0, -(base.length + 1)); // e.g. "beta.mvjce"
      const subdomains = prefix.split(".");
      return { subdomains, baseDomain: base };
    }
  }

  return null;
}

/**
 * Shared helper — look up org by slug and attach to req.
 */
async function resolveOrg(req, res, next, slug) {
  try {
    const result = await globalPool.query(
      `SELECT id, name, slug, org_type, db_connection_string,
              restrict_domain, allowed_domains, is_active, is_approved
       FROM organizations
       WHERE slug = $1`,
      [slug]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: `Organization '${slug}' not found` });
    }

    const org = result.rows[0];

    if (!org.is_active) {
      return res.status(403).json({ message: "This organization is deactivated" });
    }
    if (!org.is_approved) {
      return res.status(403).json({ message: "This organization is pending approval" });
    }

    req.org = org;
    req.organization = org;
    req.orgId = org.id;
    req.orgType = org.org_type;

    if (org.db_connection_string) {
      req.orgPool = getOrgPool(org);
    }

    return next();
  } catch (err) {
    console.error("Context middleware error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
}

async function contextMiddleware(req, res, next) {
  // ── Defaults ──────────────────────────────────
  req.env = "prod";
  req.orgId = null;
  req.org = null;
  req.organization = null;
  req.orgPool = null;
  req.globalPool = globalPool;   // always available for cross-DB lookups
  req.orgType = null;
  req.isPlatformAdminPortal = false;

  const host = req.headers.host;
  const hostname = (host || "").split(":")[0];

  // ── 1. API domains (api.* / beta-api.*) ─────────────────────
  //    Requests from the frontend always include x-org-slug so we can
  //    resolve org context the same way subdomain requests do.
  //    No org header → global context (auth, config, etc.) passes through.
  if (hostname.startsWith("api.") || hostname.startsWith("beta-api.")) {
    if (hostname.startsWith("beta-api.")) {
      req.env = "beta";
    }
    const slugHeader = req.headers["x-org-slug"];
    if (slugHeader) {
      return resolveOrg(req, res, next, slugHeader);
    }
    return next();
  }

  // ── 2. Parse subdomains ───────────────────────
  const parsed = parseHost(host);
  if (!parsed) {
    // Unknown domain — let it through as global context
    return next();
  }

  const { subdomains } = parsed;

  // ── 3. No subdomain → try Origin/Referer fallback (local dev) ──
  //   Frontend at mvjce.lvh.me:3000 calls localhost:5000 → no subdomain
  //   on localhost, but the Origin header carries the org subdomain.
  if (subdomains.length === 0) {
    const origin = req.headers.origin || req.headers.referer || "";
    let originUrl;
    try { originUrl = new URL(origin); } catch (_) { return next(); }

    const originParsed = parseHost(originUrl.host);
    if (!originParsed || originParsed.subdomains.length === 0) {
      return next();   // truly bare-domain — landing page
    }

    // Re-run the same logic with the origin's subdomains
    const originSubs = originParsed.subdomains;
    let originOrgSlug;
    if (originSubs[0] === "beta") {
      req.env = "beta";
      originOrgSlug = originSubs[1] || null;
    } else {
      originOrgSlug = originSubs[0];
    }

    const RESERVED = ["admin", "api", "beta-api", "www", "mail", "staging"];
    if (!originOrgSlug || RESERVED.includes(originOrgSlug)) {
      if (originOrgSlug === "admin") req.isPlatformAdminPortal = true;
      return next();
    }

    // Fall through to step 7 (org DB lookup) with this slug
    return resolveOrg(req, res, next, originOrgSlug);
  }

  // ── 4. Determine env & orgSlug ─────────────────
  //   beta.mvjce.codepenguin.tech → env=beta, orgSlug=mvjce
  //   mvjce.codepenguin.tech      → env=prod,  orgSlug=mvjce
  //   admin.codepenguin.tech      → env=prod,  orgSlug=admin (reserved)
  let orgSlug;
  if (subdomains[0] === "beta") {
    req.env = "beta";
    orgSlug = subdomains[1] || null;  // may be undefined if just "beta.codepenguin.tech"
  } else {
    orgSlug = subdomains[0];
  }

  // ── 5. Reserved subdomains — skip org lookup ───
  const RESERVED_SUBDOMAINS = ["admin", "api", "beta-api", "www", "mail", "staging"];
  if (orgSlug && RESERVED_SUBDOMAINS.includes(orgSlug)) {
    if (orgSlug === "admin") req.isPlatformAdminPortal = true;
    return next();
  }

  // ── 6. No org slug (e.g. beta.codepenguin.tech) → global context
  if (!orgSlug) {
    return next();
  }

  // ── 7. Validate org in DB ─────────────────────
  return resolveOrg(req, res, next, orgSlug);
}

module.exports = contextMiddleware;
