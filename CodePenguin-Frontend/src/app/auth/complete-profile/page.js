"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { completeProfile } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import ThemeLogo from "@/components/ThemeLogo";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "../auth.module.css";

export default function CompleteProfilePage() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [orgContext, setOrgContext] = useState(null); // { orgId, orgType } or null
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const auth = useAuth();

  useEffect(() => {
    const storedEmail = sessionStorage.getItem("auth_email");
    if (!storedEmail) {
      router.push("/auth");
      return;
    }
    setEmail(storedEmail);

    // Read orgContext saved by verify-otp page
    const storedCtx = sessionStorage.getItem("auth_org_context");
    if (storedCtx) {
      try {
        setOrgContext(JSON.parse(storedCtx));
      } catch (e) {
        // ignore
      }
    }
  }, [router]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!name.trim()) {
      setError("Please enter your full name");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        email,
        name: name.trim(),
        // Only include org context when present (org subdomain login)
        ...(orgContext?.orgId && { orgId: orgContext.orgId }),
        ...(orgContext?.orgType && { orgType: orgContext.orgType }),
      };

      const { ok, status, data } = await completeProfile(payload);

      if (ok) {
        auth.login(data.token, data.user, data.organizations || []);
        setSuccess("Profile created! Redirecting to dashboard...");
        sessionStorage.removeItem("auth_email");
        sessionStorage.removeItem("auth_org_context");
        setTimeout(() => router.push("/dashboard"), 1000);
      } else {
        if (status === 409) {
          setError("Account already exists. Redirecting to login...");
          setTimeout(() => router.push("/auth"), 2000);
        } else {
          setError(data.message || "Something went wrong");
        }
      }
    } catch (err) {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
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

        <h1 className={styles.authTitle}>Complete Your Profile</h1>
        <p className={styles.authSubtitle}>
          Just one more step and you&apos;re all set!
        </p>
        {orgContext && (
          <p style={{ fontSize: "12px", color: "#64748B", textAlign: "center", marginBottom: "8px" }}>
            Joining as a <strong style={{ color: "#5B9FED" }}>{orgContext.orgType}</strong> member
          </p>
        )}

        {error && <div className={styles.error}>{error}</div>}
        {success && <div className={styles.success}>{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className={styles.inputGroup}>
            <label className={styles.inputLabel}>
              Full Name <span style={{ color: "red" }}>*</span>
            </label>
            <input
              type="text"
              className={styles.input}
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              autoFocus
              required
            />
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={loading}
            style={{ marginTop: "24px" }}
          >
            {loading ? "Creating Profile..." : "Complete Registration"}
          </button>
        </form>

        <Link href="/auth" className={styles.backLink}>
          ← Start over
        </Link>
      </div>
    </div>
  );
}
