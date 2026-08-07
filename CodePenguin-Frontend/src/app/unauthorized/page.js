"use client";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuth, getDashboardPath } from "@/context/AuthContext";

export default function UnauthorizedPage() {
  const router = useRouter();
  const { organizations, isAuthenticated } = useAuth();

  function handleRedirect() {
    if (isAuthenticated) {
      router.replace(getDashboardPath(organizations));
    } else {
      router.replace("/auth");
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg-primary, #0B0F1A)",
        color: "#E2E8F0",
        fontFamily: "inherit",
      }}
    >
      <div style={{ textAlign: "center", maxWidth: 420, padding: 32 }}>
        <ShieldAlert
          size={56}
          style={{ color: "#F87171", marginBottom: 20 }}
        />
        <h1 style={{ fontSize: "1.6rem", fontWeight: 700, marginBottom: 8 }}>
          Access Denied
        </h1>
        <p
          style={{
            fontSize: "0.95rem",
            color: "#94A3B8",
            marginBottom: 28,
            lineHeight: 1.6,
          }}
        >
          You don't have permission to view this page. Your role does not allow
          access to this section.
        </p>
        <button
          onClick={handleRedirect}
          style={{
            padding: "12px 28px",
            background: "#3B82F6",
            color: "white",
            border: "none",
            borderRadius: 8,
            fontSize: "0.9rem",
            fontWeight: 600,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Go to My Dashboard
        </button>
      </div>
    </div>
  );
}
