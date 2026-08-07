"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { verifyOTP, requestOTP } from "@/lib/api";
import { getDashboardPath } from "@/lib/auth";
import { useAuth } from "@/context/AuthContext";
import { setOrgConfig } from "@/lib/localStorageUtils";
import ThemeLogo from "@/components/ThemeLogo";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "../auth.module.css";

/** Returns true if the browser is already on the given org's subdomain */
function isOnOrgSubdomain(slug) {
  if (typeof window === "undefined") return false;
  const hostname = window.location.hostname;
  // e.g., "mvjce.codepenguin.com" or "mvjce.lvh.me"
  return hostname.startsWith(`${slug}.`);
}

export default function VerifyOTPPage() {
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [cooldown, setCooldown] = useState(60);
  const inputRefs = useRef([]);
  const router = useRouter();
  const auth = useAuth();

  useEffect(() => {
    const storedEmail = sessionStorage.getItem("auth_email");
    if (!storedEmail) {
      router.push("/auth");
      return;
    }
    setEmail(storedEmail);
    inputRefs.current[0]?.focus();
  }, [router]);

  // Countdown for resend
  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  function handleChange(index, value) {
    if (value.length > 1) {
      // Handle paste
      const digits = value.replace(/\D/g, "").slice(0, 6).split("");
      const newOtp = [...otp];
      digits.forEach((d, i) => {
        if (index + i < 6) newOtp[index + i] = d;
      });
      setOtp(newOtp);
      const nextIdx = Math.min(index + digits.length, 5);
      inputRefs.current[nextIdx]?.focus();
      return;
    }

    if (!/^\d*$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto-advance
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index, e) {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  async function handleResend() {
    setError("");
    setSuccess("");
    try {
      const { ok, data } = await requestOTP(email);
      if (ok) {
        setSuccess("OTP resent successfully!");
        setCooldown(60);
        setOtp(["", "", "", "", "", ""]);
        inputRefs.current[0]?.focus();
      } else {
        setError(data.message || "Failed to resend OTP");
      }
    } catch (err) {
      setError("Network error.");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const otpString = otp.join("");
    if (otpString.length !== 6) {
      setError("Please enter all 6 digits");
      return;
    }

    setLoading(true);
    try {
      const { ok, status, data } = await verifyOTP(email, otpString);

      if (ok) {
        if (data.token) {
          // ✅ EXISTING USER
          auth.login(data.token, data.user, data.organizations || []);

          if (data.user?.isPlatformAdmin) {
            // Platform admin → admin frontend
            window.location.href = process.env.NEXT_PUBLIC_ADMIN_URL || "/admin";
            return;
          }

          const orgs = data.organizations || [];

          if (orgs.length > 0) {
            const primaryOrg = orgs[0];
            const slug = primaryOrg.slug;

            // Check if we're already on this org's subdomain
            if (slug && !isOnOrgSubdomain(slug)) {
              // Redirect to org subdomain with token
              setSuccess("Login successful! Redirecting to your organization...");
              const { protocol, host } = window.location;
              window.location.href = `${protocol}//${slug}.${host}/dashboard?token=${data.token}`;
              return;
            }

            // Already on correct org subdomain → local dashboard
            // Store org config in sessionStorage for org-scoped API calls
            if (primaryOrg.id) {
              setOrgConfig(primaryOrg);
            }
          }

          // Route to appropriate local dashboard (org users on correct subdomain, or pure developers)
          setSuccess("Login successful! Redirecting...");
          const dashPath = getDashboardPath(orgs);
          setTimeout(() => router.push(dashPath), 800);
        } else if (data.requiresProfileCompletion) {
          // 🆕 NEW USER — store orgContext for complete-profile page
          if (data.orgContext) {
            sessionStorage.setItem("auth_org_context", JSON.stringify(data.orgContext));
          } else {
            sessionStorage.removeItem("auth_org_context");
          }
          setSuccess("OTP verified! Complete your profile...");
          setTimeout(() => router.push("/auth/complete-profile"), 800);
        }
      } else {
        setError(data.message || "Verification failed");
        if (status === 403) {
          // Account locked
          setOtp(["", "", "", "", "", ""]);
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

        <h1 className={styles.authTitle}>Verify OTP</h1>
        <p className={styles.authSubtitle}>
          Enter the 6-digit code sent to{" "}
          <strong style={{ color: "var(--cyan-400)" }}>{email}</strong>
        </p>

        {error && <div className={styles.error}>{error}</div>}
        {success && <div className={styles.success}>{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className={styles.otpContainer}>
            {otp.map((digit, i) => (
              <input
                key={i}
                ref={(el) => (inputRefs.current[i] = el)}
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={styles.otpBox}
                value={digit}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                disabled={loading}
              />
            ))}
          </div>

          <div className={styles.timerRow}>
            {cooldown > 0 ? (
              <span className={styles.timer}>
                Resend OTP in {cooldown}s
              </span>
            ) : (
              <button
                type="button"
                className={styles.resendBtn}
                onClick={handleResend}
              >
                Resend OTP
              </button>
            )}
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={loading || otp.join("").length !== 6}
          >
            {loading ? "Verifying..." : "Verify OTP"}
          </button>
        </form>

        <Link href="/auth" className={styles.backLink}>
          ← Change email
        </Link>
      </div>
    </div>
  );
}
