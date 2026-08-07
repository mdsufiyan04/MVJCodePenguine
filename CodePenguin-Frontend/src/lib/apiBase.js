/**
 * Shared API base URL resolver.
 *
 * Previously contained inline subdomain-rebuilding logic.
 * Now delegates to getTenantConfig() so that:
 *  - prod hostname  → NEXT_PUBLIC_API_PROD
 *  - beta hostname  → NEXT_PUBLIC_API_BETA
 *  - localhost      → NEXT_PUBLIC_API_URL (local dev)
 *
 * All other files (api.js, orgUtils.js, etc.) continue to import
 * getApiBaseUrl() / API_BASE_URL from here — no changes needed there.
 */

import { getTenantApiBase } from "./tenantConfig";
export { getRuntimeConfig } from "./runtimeConfig";

/**
 * Returns the correct API base URL for the current hostname + environment.
 * Safe to call from client components and during SSR.
 */
export function getApiBaseUrl() {
  return getTenantApiBase();
}

/**
 * Pre-resolved value for "use client" modules that import at module scope.
 * On SSR this returns the prod API (safe default).
 */
export const API_BASE_URL =
  typeof window !== "undefined"
    ? getApiBaseUrl()
    : (process.env.NEXT_PUBLIC_API_PROD || "https://api.codepenguin.tech");
