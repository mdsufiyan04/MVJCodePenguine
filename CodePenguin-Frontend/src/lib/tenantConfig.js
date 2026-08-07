/**
 * getTenantConfig()
 *
 * Single source of truth for tenant detection.
 * Now delegates to getRuntimeConfig() from runtimeConfig.js and maps
 * the return shape for backward compatibility.
 *
 * hostname examples → returns:
 *   localhost                     → { env:"local", slug:null,    apiBase:"http://localhost:5000" }
 *   localhost?env=beta&tenant=x   → { env:"beta",  slug:"x",    apiBase:"https://beta-api.codepenguin.tech" }
 *   codepenguin.tech              → { env:"prod",  slug:null,    apiBase:"https://api.codepenguin.tech" }
 *   mvjce.codepenguin.tech        → { env:"prod",  slug:"mvjce", apiBase:"https://api.codepenguin.tech" }
 *   beta.codepenguin.tech         → { env:"beta",  slug:null,    apiBase:"https://beta-api.codepenguin.tech" }
 *   beta.mvjce.codepenguin.tech   → { env:"beta",  slug:"mvjce", apiBase:"https://beta-api.codepenguin.tech" }
 */

import { getRuntimeConfig } from "./runtimeConfig";

/**
 * @returns {{ env: "local"|"prod"|"beta", slug: string|null, apiBase: string }}
 */
export function getTenantConfig() {
  const { env, tenant, apiBase } = getRuntimeConfig();
  return { env, slug: tenant, apiBase };
}

/**
 * Convenience: just the slug. Drop-in for getSubdomainSlug().
 */
export function getTenantSlug() {
  return getTenantConfig().slug;
}

/**
 * Convenience: just the apiBase. Drop-in for getApiBaseUrl().
 */
export function getTenantApiBase() {
  return getTenantConfig().apiBase;
}
