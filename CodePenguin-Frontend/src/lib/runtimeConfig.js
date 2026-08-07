/**
 * getRuntimeConfig()
 *
 * Single entry-point for environment + tenant detection based on URL hostname.
 *
 * Domain structure:
 *   codepenguin.tech              → env=prod,  tenant=null
 *   mvjce.codepenguin.tech        → env=prod,  tenant=mvjce
 *   beta.codepenguin.tech         → env=beta,  tenant=null
 *   beta.mvjce.codepenguin.tech   → env=beta,  tenant=mvjce
 *   localhost                     → env=local, tenant=null
 *   localhost?env=beta&tenant=mvjce → env=beta, tenant=mvjce  (dev override)
 *
 * Backend API selection:
 *   prod  → https://api.codepenguin.tech
 *   beta  → https://beta-api.codepenguin.tech
 *   local → http://localhost:5000
 *
 * Hostnames containing "-api" (e.g. api.codepenguin.tech) are backend
 * domains and are left untouched — this function will never rewrite them.
 *
 * Works on Vercel with wildcard domain *.codepenguin.tech and on localhost.
 */

const LOCAL_API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const PROD_API  = process.env.NEXT_PUBLIC_API_PROD || "https://api.codepenguin.tech";
const BETA_API  = process.env.NEXT_PUBLIC_API_BETA || "https://beta-api.codepenguin.tech";

/**
 * @returns {{ env: "local" | "prod" | "beta", tenant: string | null, apiBase: string }}
 */
export function getRuntimeConfig() {
  // ── SSR / build-time: safe prod defaults ──────────────────
  if (typeof window === "undefined") {
    return { env: "prod", tenant: null, apiBase: PROD_API };
  }

  const hostname = window.location.hostname;

  // ── Ignore backend API domains ────────────────────────────
  if (hostname.includes("-api")) {
    return { env: "prod", tenant: null, apiBase: PROD_API };
  }

  // ── Localhost / lvh.me / local development ────────────────
  const isLocal = hostname === "localhost"
    || hostname === "127.0.0.1"
    || hostname === "lvh.me"
    || hostname.endsWith(".lvh.me");

  if (isLocal) {
    const params = new URLSearchParams(window.location.search);
    const envOverride    = params.get("env");    // "beta" | "prod" | null
    const tenantOverride = params.get("tenant"); // e.g. "mvjce" | null

    // Extract tenant from lvh.me subdomain: mvjce.lvh.me → "mvjce"
    // Multi-level subdomains (e.g. mvjce.mvj.lvh.me) → take only the first part ("mvjce")
    let tenant = tenantOverride || null;
    if (!tenant && hostname.endsWith(".lvh.me") && hostname !== "lvh.me") {
      const subdomainPart = hostname.replace(".lvh.me", "");
      // Take only the first subdomain segment (mirrors prod logic)
      tenant = subdomainPart.split(".")[0];
    }

    let env     = "local";
    let apiBase = LOCAL_API;

    if (envOverride === "beta") {
      env     = "beta";
      apiBase = BETA_API;
    } else if (envOverride === "prod") {
      env     = "prod";
      apiBase = PROD_API;
    }

    return { env, tenant, apiBase };
  }

  // ── Production / Beta hostname detection ──────────────────
  const parts = hostname.split(".");

  // Detect "beta." prefix
  let isBeta = false;
  let effectiveParts = [...parts];

  if (effectiveParts[0] === "beta") {
    isBeta = true;
    effectiveParts = effectiveParts.slice(1); // strip "beta."
  }

  const env = isBeta ? "beta" : "prod";

  // Detect tenant slug: after stripping "beta.", if 3+ parts remain
  // and the first is not "www", it's a tenant subdomain.
  let tenant = null;
  if (effectiveParts.length >= 3 && effectiveParts[0] !== "www") {
    tenant = effectiveParts[0];
  }

  // Select API base
  const apiBase = isBeta ? BETA_API : PROD_API;

  return { env, tenant, apiBase };
}
