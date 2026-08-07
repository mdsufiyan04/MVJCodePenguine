"use client";
/**
 * /portal — Tenant portal entry point.
 *
 * The middleware rewrites `slug.codepenguin.tech` → `/portal`.
 * This component reads the tenant slug client-side via getTenantConfig()
 * and redirects to the appropriate dashboard login.
 *
 * If for any reason this page is visited without a slug
 * (e.g. direct navigation to /portal on localhost), it falls back to "/".
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getTenantConfig } from "@/lib/tenantConfig";

export default function PortalEntryPage() {
  const router = useRouter();

  useEffect(() => {
    const { slug } = getTenantConfig();
    if (slug) {
      // Tenant portal → go straight to login
      router.replace("/auth/login");
    } else {
      // No slug → should not normally happen; fall back to landing
      router.replace("/");
    }
  }, [router]);

  // Minimal loading state while redirect fires
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "system-ui, sans-serif",
        color: "#6B7280",
      }}
    >
      Loading portal…
    </div>
  );
}
