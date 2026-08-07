"use client";

import { createContext, useContext, useState, useEffect, useMemo } from "react";
import { getRuntimeConfig } from "@/lib/runtimeConfig";

/**
 * OrgContext — provides org config derived from runtimeConfig.js (hostname-based)
 * and fetches full org data from GET {apiBase}/api/config/{slug}.
 *
 * Usage:
 *   const { slug, env, apiUrl, org, loading } = useOrg();
 *
 * Returned `org` shape (from backend):
 *   { id, name, slug, logo_url, org_type, restrict_domain, allowed_domains }
 */

const OrgContext = createContext(null);

export function OrgProvider({ children }) {
  const [orgData, setOrgData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Derive env, tenant, apiBase from hostname (client-side only)
  const config = useMemo(() => {
    if (typeof window === "undefined") {
      return { env: "local", tenant: null, apiBase: "http://localhost:5000" };
    }
    return getRuntimeConfig();
  }, []);

  const { env, tenant: slug, apiBase: apiUrl } = config;

  // Fetch org config from backend when slug is known
  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiUrl}/api/config/${slug}`, {
          headers: { Accept: "application/json" },
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setOrgData(data);
          setError(null);
        } else if (!cancelled) {
          setError(`Organization "${slug}" not found`);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(`[OrgProvider] Org config fetch failed for "${slug}":`, err);
          setError("Failed to load organization");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [slug, apiUrl]);

  const value = useMemo(
    () => ({
      slug,
      env,
      apiUrl,
      org: orgData,
      loading,
      error,
    }),
    [slug, env, apiUrl, orgData, loading, error]
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

/**
 * useOrg() — access org context from any client component.
 *
 * @returns {{
 *   slug:    string | null,
 *   env:     "local" | "prod" | "beta",
 *   apiUrl:  string,
 *   org:     { id: number, name: string, slug: string, logo_url: string, org_type: string, restrict_domain: boolean, allowed_domains: string[] } | null,
 *   loading: boolean,
 *   error:   string | null
 * }}
 */
export function useOrg() {
  const ctx = useContext(OrgContext);
  if (!ctx) {
    throw new Error("useOrg() must be used within an <OrgProvider>");
  }
  return ctx;
}
