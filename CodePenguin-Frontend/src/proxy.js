/**
 * Next.js proxy — Subdomain-Based Multi-Tenant Routing + Security Gate
 *
 * Rules:
 *   1. Ignore API domains (api.*, *-api.*)
 *   2. Pass through localhost (local dev)
 *   3. Pass through root domain (landing page)
 *   4. For tenant subdomains: validate slug against DB via GET /api/config/:slug
 *      - 200 → allow through
 *      - anything else → redirect to /org-not-found?slug=<slug>
 *   5. Redirect tenant root "/" and "/auth" → /auth/login?role=org
 */

import { NextResponse } from "next/server";

// Uses NEXT_PUBLIC_API_URL — set per environment at build time:
//   .env.local → http://localhost:5000
//   .env.beta  → https://beta-api.codepenguin.tech
//   .env.prod  → https://api.codepenguin.tech
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://api.codepenguin.tech";

function parseTenantHost(host) {
  const hostname = host.split(":")[0]; // strip port

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "lvh.me" ||
    hostname.endsWith(".lvh.me")
  ) {
    return { slug: null, isLocal: true };
  }

  // Ignore API domains — DNS routes these to the backend anyway
  if (hostname.includes("-api") || hostname.startsWith("api.")) {
    return { slug: null, isApi: true };
  }

  let parts = hostname.split(".");

  // Strip leading "beta." prefix
  // e.g. "mvjce.beta.codepenguin.tech" → ["mvjce","codepenguin","tech"]
  if (parts[0] === "beta") {
    parts = parts.slice(1);
  }

  // 3+ remaining parts → first part is the tenant slug
  // ["mvjce","codepenguin","tech"] → "mvjce"
  // ["codepenguin","tech"]        → null (root domain)
  const slug = parts.length >= 3 && parts[0] !== "www" ? parts[0] : null;

  return { slug };
}

export async function proxy(request) {
  const host = request.headers.get("host") || "";
  const pathname = request.nextUrl.pathname;
  const { slug, isLocal, isApi } = parseTenantHost(host);

  // ── API domains: pass through ──────────────────────────────
  if (isApi) return NextResponse.next();

  // ── Localhost: pass through ───────────────────────────────
  if (isLocal) return NextResponse.next();

  // ── No tenant (root / landing page): pass through ─────────
  if (!slug) return NextResponse.next();

  // ── Skip validation for the not-found page itself (avoid loop)
  if (pathname.startsWith("/org-not-found")) {
    return NextResponse.next();
  }

  // ── Validate tenant slug against the database ──────────────
  try {
    const res = await fetch(
      `${API_BASE}/api/config/${encodeURIComponent(slug)}`,
      { headers: { Accept: "application/json" }, cache: "no-store" }
    );
    if (res.status !== 200) {
      const notFoundUrl = request.nextUrl.clone();
      notFoundUrl.pathname = "/org-not-found";
      notFoundUrl.searchParams.set("slug", slug);
      return NextResponse.redirect(notFoundUrl);
    }
  } catch {
    // If the API is unreachable, fail open — don't block real users
    // during backend downtime. The app will handle the error state.
    return NextResponse.next();
  }

  // ── Redirect tenant root "/" and "/auth" → /auth/login?role=org ──
  if (pathname === "/" || pathname === "/auth") {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.searchParams.set("role", "org");
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
