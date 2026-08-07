"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, Code2, ArrowRight } from "lucide-react";
import ThemeLogo from "@/components/ThemeLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { getRuntimeConfig } from "@/lib/runtimeConfig";
import { useAuth, getDashboardPath } from "@/context/AuthContext";
import styles from "./auth.module.css";

export default function AuthSelectionPage() {
  const router = useRouter();
  const { isAuthenticated, organizations, loading: authLoading } = useAuth();
  const [ready, setReady] = useState(false);

  // ── Auto-redirect if already logged in ──────────────────
  useEffect(() => {
    if (authLoading) return;
    if (isAuthenticated) {
      router.replace(getDashboardPath(organizations));
    }
  }, [authLoading, isAuthenticated, organizations, router]);

  // ── Org subdomain detection ──────────────────────────────
  useEffect(() => {
    const { tenant } = getRuntimeConfig();

    if (tenant) {
      // Org subdomain detected — skip the two-card screen entirely.
      router.replace("/auth/login?role=org");
    } else {
      // Global domain — show the normal two-card choice screen.
      setReady(true);
    }
  }, [router]);

  // Show spinner while auth state resolves or subdomain check is pending
  if (authLoading || isAuthenticated || !ready) {
    return (
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        height: "100vh", background: "var(--bg-primary, #0B0F1A)",
      }}>
        <div style={{
          width: 32, height: 32,
          border: "3px solid rgba(59,130,246,0.2)",
          borderTopColor: "#3B82F6",
          borderRadius: "50%",
          animation: "spin 0.8s linear infinite",
        }} />
      </div>
    );
  }

  return (
    <div className={styles.authPage}>
      <div className={styles.themeToggleWrap}>
        <ThemeToggle />
      </div>
      <div className={styles.authCard} style={{ maxWidth: "800px" }}>
        <div className={styles.logoSection}>
          <ThemeLogo width={250} height={60} priority />
        </div>

        <h1 className={styles.authTitle}>Welcome to CodePenguin</h1>
        <p className={styles.authSubtitle}>Select your login type to continue</p>

        <div className={styles.selectionContainer}>
          {/* Organization Login */}
          <Link
            href="/auth/login?role=organization"
            className={styles.selectionCard}
          >
            <div className={styles.cardIcon}>
              <Building2 size={32} />
            </div>
            <h3 className={styles.cardTitle}>Organization Login</h3>
            <p className={styles.cardDesc}>
              For institutions, coordinators, and administrators managing assessments.
            </p>
            <div className={styles.cardBtn}>
              Continue as Organization <ArrowRight size={16} />
            </div>
          </Link>

          {/* Developer Login */}
          <Link
            href="/auth/login?role=developer"
            className={styles.selectionCard}
          >
            <div className={styles.cardIcon}>
              <Code2 size={32} />
            </div>
            <h3 className={styles.cardTitle}>Developer Login</h3>
            <p className={styles.cardDesc}>
              For students and developers accessing assessments and practice modules.
            </p>
            <div className={styles.cardBtn}>
              Continue as Developer <ArrowRight size={16} />
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
