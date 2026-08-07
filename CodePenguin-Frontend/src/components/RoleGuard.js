"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

/**
 * Wraps children and enforces role-based access.
 *
 * Usage:
 *   <RoleGuard allowedRoles={["super_admin"]}>
 *     <SuperAdminLayout>{children}</SuperAdminLayout>
 *   </RoleGuard>
 *
 * - If not authenticated → redirect to /auth
 * - If wrong role → redirect to /unauthorized
 */
export default function RoleGuard({ allowedRoles = [], children }) {
  const { role, isAuthenticated, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    if (!isAuthenticated) {
      router.replace("/auth");
      return;
    }

    if (!allowedRoles.includes(role)) {
      router.replace("/unauthorized");
    }
  }, [loading, isAuthenticated, role, allowedRoles, router]);

  // Show nothing while checking
  if (loading || !isAuthenticated || !allowedRoles.includes(role)) {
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

  return children;
}
