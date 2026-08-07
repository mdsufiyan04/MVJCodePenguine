"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { UserPlus, AlertCircle, Loader2, Lock, Building2, Mail, User, Shield } from "lucide-react";
import { validateInviteToken, acceptInvite } from "@/lib/api";
import { getDashboardPath } from "@/lib/auth";
import { useAuth } from "@/context/AuthContext";
import styles from "../create-super-admin/createSuperAdmin.module.css";

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const auth = useAuth();
  const token = searchParams.get("token");

  // ── State ──
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [inviteData, setInviteData] = useState(null);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  // ── Validate token on mount ──
  useEffect(() => {
    if (!token) {
      setError("Invalid invite link — no token provided.");
      setLoading(false);
      return;
    }

    async function validate() {
      try {
        const { ok, data } = await validateInviteToken(token);
        if (ok) {
          setInviteData(data);
        } else {
          setError(data?.message || "This invite link is invalid or has expired.");
        }
      } catch (err) {
        setError("Unable to validate invite. Please try again later.");
      } finally {
        setLoading(false);
      }
    }

    validate();
  }, [token]);

  // ── Toast auto-dismiss ──
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // ── Submit handler ──
  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    try {
      const { ok, data } = await acceptInvite({ token, name: name.trim() });

      if (ok) {
        // Save auth (JWT + user + orgs) and redirect to role-based dashboard
        auth.login(data.token, data.user, data.organizations || []);
        router.push(getDashboardPath(data.organizations || []));
      } else {
        setToast(data?.message || "Something went wrong. Please try again.");
        setSubmitting(false);
      }
    } catch (err) {
      setToast("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  // ── RENDER: Loading ──
  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.card}>
          <div className={styles.loadingContainer}>
            <Loader2 size={40} className={styles.spinner} style={{ color: "#3B82F6" }} />
            <p className={styles.loadingText}>Validating your invite…</p>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  // ── RENDER: Error ──
  if (error) {
    return (
      <div className={styles.page}>
        <div className={styles.errorCard}>
          <div className={`${styles.iconBadge} ${styles.iconBadgeError}`}>
            <AlertCircle size={28} />
          </div>
          <h1 className={styles.errorTitle}>Invite Invalid</h1>
          <p className={styles.errorMessage}>{error}</p>
          <a href="/" className={styles.backBtn}>
            ← Back to Home
          </a>
        </div>
        <Footer />
      </div>
    );
  }

  // ── RENDER: Form ──
  return (
    <div className={styles.page}>
      {/* Toast */}
      {toast && (
        <div className={styles.toast}>
          <AlertCircle size={18} />
          {toast}
        </div>
      )}

      <div className={styles.card}>
        <div className={`${styles.iconBadge} ${styles.iconBadgePrimary}`}>
          <UserPlus size={28} />
        </div>

        <h1 className={styles.title}>Accept Admin Invitation</h1>
        <p className={styles.subtitle}>
          You've been invited to join <strong>{inviteData.orgName}</strong> as an Admin on CodePenguin.
        </p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {/* Organization (read-only) */}
          <div className={styles.inputGroup}>
            <label className={styles.label}>
              <Building2 size={14} className={styles.labelIcon} />
              Organization
            </label>
            <input
              type="text"
              className={styles.inputReadonly}
              value={inviteData.orgName}
              readOnly
              tabIndex={-1}
            />
          </div>

          {/* Email (read-only) */}
          <div className={styles.inputGroup}>
            <label className={styles.label}>
              <Mail size={14} className={styles.labelIcon} />
              Email
            </label>
            <input
              type="email"
              className={styles.inputReadonly}
              value={inviteData.email}
              readOnly
              tabIndex={-1}
            />
          </div>

          {/* Role (read-only) */}
          <div className={styles.inputGroup}>
            <label className={styles.label}>
              <Shield size={14} className={styles.labelIcon} />
              Role
            </label>
            <input
              type="text"
              className={styles.inputReadonly}
              value={inviteData.role === "admin" ? "Admin" : inviteData.role}
              readOnly
              tabIndex={-1}
            />
          </div>

          <div className={styles.divider} />

          {/* Full Name (editable) */}
          <div className={styles.inputGroup}>
            <label className={styles.label}>
              <User size={14} className={styles.labelIcon} />
              Full Name
            </label>
            <input
              type="text"
              className={styles.input}
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              disabled={submitting}
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            className={styles.submitBtn}
            disabled={submitting || !name.trim()}
          >
            {submitting ? (
              <>
                <Loader2 size={18} className={styles.spinner} />
                Activating…
              </>
            ) : (
              "Accept Invitation"
            )}
          </button>
        </form>
      </div>

      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <div className={styles.footer}>
      <p className={styles.footerText}>
        <Lock size={12} />
        Secure one-time invite link · Expires in 7 days
      </p>
      <p className={styles.footerBrand}>Powered by CodePenguin</p>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className={styles.page}>
          <div className={styles.card}>
            <div className={styles.loadingContainer}>
              <Loader2 size={40} className={styles.spinner} style={{ color: "#3B82F6" }} />
              <p className={styles.loadingText}>Loading…</p>
            </div>
          </div>
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
