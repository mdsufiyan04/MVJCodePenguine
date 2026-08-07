/**
 * Shared org-context utilities.
 * Centralises subdomain detection and org_config bootstrapping
 * so every layout/page uses the same logic.
 *
 * Uses encrypted localStorage (via localStorageUtils) as the primary
 * persistence layer, with sessionStorage kept in sync for backward compat.
 *
 * Subdomain / slug detection now delegates to getTenantConfig() so that
 * the "beta." prefix is stripped correctly for both prod and beta environments.
 */

import { getOrgConfig, setOrgConfig, getOrganizations as getStoredOrgs } from "./localStorageUtils";
import { getApiBaseUrl } from "./apiBase";
import { getTenantSlug } from "./tenantConfig";

const API_BASE = getApiBaseUrl();

/**
 * Extract the org subdomain slug from the current hostname.
 * Delegates to getTenantConfig() so beta. prefixes are handled:
 *   mvjce.codepenguin.tech        → "mvjce"
 *   beta.mvjce.codepenguin.tech   → "mvjce"
 *   codepenguin.tech              → null
 *   beta.codepenguin.tech         → null
 *   localhost                     → null
 */
export function getSubdomainSlug() {
  return getTenantSlug();
}

/**
 * Helper: extract a usable org ID from an org object.
 */
function extractOrgId(org) {
  return org?.id || org?.org_id || org?.orgId || null;
}

/**
 * Ensure `org_config` exists in localStorage (and sessionStorage).
 *
 * Resolution order:
 * 1. Encrypted localStorage (`getOrgConfig()`) — survives tab close.
 * 2. sessionStorage cache (legacy compat).
 * 3. Subdomain slug fetch from `/api/config/:slug`.
 * 4. First org from the encrypted `organizations` list in localStorage.
 * 5. First org from the `organizations` array passed in from AuthContext.
 *
 * @param {Array} organizations – from AuthContext
 * @returns {Promise<boolean>} true when ready (even if no org found)
 */
export async function ensureOrgConfig(organizations = []) {
  if (typeof window === "undefined") return true;

  // 1. Already in encrypted localStorage?
  const persisted = getOrgConfig();
  if (persisted && extractOrgId(persisted)) {
    // Sync to sessionStorage in case it was cleared
    sessionStorage.setItem("org_config", JSON.stringify(persisted));
    return true;
  }

  // 2. Legacy: check sessionStorage (may have been set by other code)
  const sessionStored = sessionStorage.getItem("org_config");
  if (sessionStored) {
    try {
      const parsed = JSON.parse(sessionStored);
      if (extractOrgId(parsed)) {
        // Promote to encrypted localStorage
        setOrgConfig(parsed);
        return true;
      }
    } catch {
      // corrupt → continue
    }
  }

  // 3. Try subdomain fetch (uses getTenantSlug() → beta-aware)
  const slug = getSubdomainSlug();
  if (slug) {
    try {
      const res = await fetch(`${API_BASE}/api/config/${slug}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.organization) {
          setOrgConfig(data.organization); // persists to both localStorage + sessionStorage
          return true;
        }
      }
    } catch {
      // network error → fall through
    }
  }

  // 4. Fallback: use first org from encrypted localStorage organizations
  const storedOrgs = getStoredOrgs();
  if (storedOrgs && storedOrgs.length > 0) {
    const org = storedOrgs.find((o) => extractOrgId(o)) || storedOrgs[0];
    if (org && extractOrgId(org)) {
      setOrgConfig(org);
      return true;
    }
  }

  // 5. Fallback: use first org from auth context array
  if (organizations.length > 0) {
    const org = organizations.find((o) => extractOrgId(o)) || organizations[0];
    if (org && extractOrgId(org)) {
      setOrgConfig(org);
      return true;
    }
  }

  return true; // proceed even without org
}
