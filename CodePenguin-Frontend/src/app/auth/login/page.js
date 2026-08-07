"use client";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { requestOTP } from "@/lib/api";
import { getRuntimeConfig } from "@/lib/runtimeConfig";
import { setOrgConfig } from "@/lib/localStorageUtils";
import { useAuth, getDashboardPath } from "@/context/AuthContext";
import ThemeLogo from "@/components/ThemeLogo";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "../auth.module.css";

// Valid roles accepted by this page
const VALID_ROLES = ["organization", "developer", "org"];

function LoginForm() {
  const searchParams = useSearchParams();
  const role = searchParams.get("role"); // "organization" | "developer" | "org"
  const invited = searchParams.get("invited") === "1";
  const router = useRouter();
  const { isAuthenticated, organizations, loading: authLoading } = useAuth();

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Org state — populated when on an org subdomain
  const [org, setOrg] = useState(null);
  const [orgLoading, setOrgLoading] = useState(true);

  // ── Auto-redirect if already logged in ──────────────────
  useEffect(() => {
    if (authLoading) return;
    if (isAuthenticated) {
      router.replace(getDashboardPath(organizations));
    }
  }, [authLoading, isAuthenticated, organizations, router]);

  // ── Validate role ──────────────────────────────────────────
  useEffect(() => {
    if (!VALID_ROLES.includes(role)) {
      router.replace("/auth");
    }
  }, [role, router]);

  // ── Fetch org config from subdomain slug ──────────────────
  useEffect(() => {
    async function fetchOrgConfig() {
      try {
        const { tenant: slug, apiBase } = getRuntimeConfig();

        if (!slug) {
          setOrgLoading(false);
          return;
        }

        // Try session cache first
        const cached = sessionStorage.getItem("org_config");
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (parsed.slug === slug) {
              setOrg(parsed);
              setOrgLoading(false);
              return;
            }
          } catch {
            // corrupt cache — fall through
          }
        }

        const res = await fetch(`${apiBase}/api/config/${slug}`);
        if (res.ok) {
          const data = await res.json();
          if (data.organization) {
            setOrg(data.organization);
            setOrgConfig(data.organization); // persist to encrypted localStorage + sessionStorage
          }
        }
      } catch (err) {
        console.error("Failed to fetch org config:", err);
      } finally {
        setOrgLoading(false);
      }
    }
    fetchOrgConfig();
  }, []);

  // ── Countdown timer for resend cooldown ───────────────────
  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  // ── Submit handler ────────────────────────────────────────
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Please enter your email address");
      return;
    }

    // Domain enforcement — applies whenever we're on an org subdomain
    // (role=org always has org, but also catch role=organization on subdomain)
    if (org && org.restrictDomain && org.allowedDomains?.length > 0) {
      const emailDomain = email.split("@")[1]?.toLowerCase();
      if (!org.allowedDomains.map((d) => d.toLowerCase()).includes(emailDomain)) {
        setError(
          `Only ${org.allowedDomains.join(" or ")} emails are allowed for ${org.name}.`
        );
        return;
      }
    }

    setLoading(true);
    try {
      const { ok, status, data } = await requestOTP(email.trim());

      if (ok) {
        setSuccess(data.message || "OTP sent successfully!");
        setCooldown(60);
        sessionStorage.setItem("auth_email", email.trim());
        setTimeout(() => {
          router.push("/auth/verify-otp");
        }, 1000);
      } else {
        setError(data.message || "Something went wrong");
        if (status === 429) {
          const match = data.message?.match(/(\d+)\s*second/);
          if (match) setCooldown(parseInt(match[1]));
          else setCooldown(45);
        }
      }
    } catch {
      setError("Network error. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }

  // ── Derived display values ────────────────────────────────
  const isOrgSubdomain = role === "org"; // came from org subdomain redirect
  const isOrgRole = role === "organization" || isOrgSubdomain;

  // Title: prefer org name when available
  const title = isOrgSubdomain && org
    ? `Sign in to ${org.name}`
    : isOrgRole
      ? "Organization Login"
      : "Developer Login";

  const subtitle = "Enter your registered email to receive a one-time password.";

  // Email placeholder from allowed domain if restricted
  const emailPlaceholder =
    org?.restrictDomain && org.allowedDomains?.length > 0
      ? `name@${org.allowedDomains[0]}`
      : isOrgRole
        ? "name@institution.edu"
        : "name@example.com";

  // Show loading state while we resolve org config on subdomains
  if (!role || (isOrgSubdomain && orgLoading)) {
    return <div className={styles.authPage} />;
  }

  return (
    <div className={styles.authPage}>
      <div className={styles.themeToggleWrap}>
        <ThemeToggle />
      </div>
      <div className={styles.authCard}>
        <div className={styles.logoSection}>
          <ThemeLogo width={250} height={60} priority />
        </div>

        {/* Org badge — shown when on an org subdomain and org is loaded */}
        {isOrgSubdomain && org && (
          <div className={styles.orgBadge}>
            <span className={styles.orgBadgeLabel}>{org.name}</span>
          </div>
        )}

        <h1 className={styles.authTitle}>{title}</h1>
        <p className={styles.authSubtitle}>{subtitle}</p>

        {/* Account activated banner — shown after invite acceptance */}
        {invited && (
          <div style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "12px 16px", borderRadius: 10, marginBottom: 16,
            background: "rgba(16,185,129,0.08)",
            border: "1px solid rgba(16,185,129,0.25)",
            color: "#10B981", fontSize: "0.88rem", fontWeight: 500,
          }}>
            ✅ Account activated! Sign in to access your dashboard.
          </div>
        )}

        {error && <div className={styles.error}>{error}</div>}
        {success && <div className={styles.success}>{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className={styles.inputGroup}>
            <label className={styles.inputLabel}>
              {isOrgRole ? "Organization Email" : "Developer Email"}{" "}
              <span style={{ color: "red" }}>*</span>
            </label>
            <input
              type="email"
              className={styles.input}
              placeholder={emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading || cooldown > 0}
              autoFocus
              required
            />
            {org?.restrictDomain && org.allowedDomains?.length > 0 && (
              <div className={styles.domainHint}>
                Only {org.allowedDomains.join(", ")} emails allowed
              </div>
            )}
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={loading || cooldown > 0}
          >
            {loading
              ? "Sending..."
              : cooldown > 0
                ? `Resend in ${cooldown}s`
                : "Send OTP"}
          </button>
        </form>

        {/* Hide "back" link on org subdomains — they have no choice screen to go back to */}
        {!isOrgSubdomain && (
          <Link href="/auth" className={styles.backLink}>
            ← Back to role selection
          </Link>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className={styles.authPage} />}>
      <LoginForm />
    </Suspense>
  );
}
