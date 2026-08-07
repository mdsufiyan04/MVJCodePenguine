"use client";
import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, getDashboardPath } from "@/context/AuthContext";
import { getMe } from "@/lib/api";
import { setToken as saveToken, setOrgConfig } from "@/lib/localStorageUtils";
import { getRuntimeConfig } from "@/lib/runtimeConfig";
import { Suspense } from "react";

function DashboardRouterInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, organizations, loading, login } = useAuth();
  const handlingToken = useRef(false);

  useEffect(() => {
    if (loading) return;

    const urlToken = searchParams.get("token");

    if (urlToken && !handlingToken.current) {
      // Arriving from cross-subdomain redirect — bootstrap session from token
      handlingToken.current = true;

      // Save token immediately so API calls work
      saveToken(urlToken);

      // Fetch user data using the token
      getMe()
        .then(async ({ ok, data }) => {
          if (ok) {
            const user = data.user || data;
            const orgs = data.organizations || [];

            // Bootstrap auth context
            login(urlToken, user, orgs);

            // Fetch org config from subdomain slug for org-scoped API calls
            const { tenant: slug, apiBase } = getRuntimeConfig();

            if (slug) {
              try {
                const configRes = await fetch(`${apiBase}/api/config/${slug}`);
                if (configRes.ok) {
                  const configData = await configRes.json();
                  if (configData?.organization) {
                    setOrgConfig(configData.organization);
                  }
                }
              } catch {
                // Fallback: store first org from auth/me if config fetch fails
                if (orgs.length > 0) {
                  setOrgConfig(orgs[0]);
                }
              }
            } else if (orgs.length > 0) {
              setOrgConfig(orgs[0]);
            }

            // Clean token from URL
            window.history.replaceState({}, "", "/dashboard");

            // Route to correct dashboard
            const dashPath = getDashboardPath(orgs);
            router.replace(dashPath);
          } else {
            // Token invalid — redirect to auth
            router.replace("/auth");
          }
        })
        .catch(() => {
          router.replace("/auth");
        });

      return;
    }

    if (!isAuthenticated) {
      router.replace("/auth");
      return;
    }

    router.replace(getDashboardPath(organizations));
  }, [loading, isAuthenticated, organizations, router, searchParams, login]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        background: "var(--bg-primary, #0B0F1A)",
      }}
    >
      <div
        style={{
          width: 36,
          height: 36,
          border: "3px solid rgba(59,130,246,0.2)",
          borderTopColor: "#3B82F6",
          borderRadius: "50%",
          animation: "spin 0.8s linear infinite",
        }}
      />
    </div>
  );
}

export default function DashboardRouter() {
  return (
    <Suspense
      fallback={
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "var(--bg-primary, #0B0F1A)" }}>
          <div style={{ width: 36, height: 36, border: "3px solid rgba(59,130,246,0.2)", borderTopColor: "#3B82F6", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
        </div>
      }
    >
      <DashboardRouterInner />
    </Suspense>
  );
}
