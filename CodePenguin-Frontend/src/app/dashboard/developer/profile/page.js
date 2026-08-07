"use client";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { User, Mail, Hash, GitBranch, Calendar, Pencil, LogOut } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

export default function DeveloperProfilePage() {
  const router = useRouter();
  const { user, logout: authLogout } = useAuth();

  function handleLogout() {
    authLogout();
    router.push("/");
  }

  if (!user) return null;

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Profile</h1>
        <p className={styles.pageSubtitle}>Your developer profile information.</p>
      </div>

      {/* Profile Header Card */}
      <div className={styles.sectionCard} style={{ textAlign: "center", paddingTop: 40, paddingBottom: 32 }}>
        <div style={{
          width: 80, height: 80, borderRadius: "50%",
          background: "linear-gradient(135deg, #06B6D4, #3B82F6)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: "2rem", fontWeight: 800, color: "white",
          margin: "0 auto 16px",
        }}>
          {user.name ? user.name.charAt(0).toUpperCase() : "D"}
        </div>
        <h2 style={{ fontSize: "1.3rem", fontWeight: 700, color: "#ffffff", marginBottom: 4 }}>
          {user.name || "Developer"}
        </h2>
        <p style={{ fontSize: "0.88rem", color: "#06B6D4", fontWeight: 600 }}>
          Global Developer
        </p>
      </div>

      {/* Details */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 24 }}>Personal Information</h2>
        <div className={styles.settingsGrid}>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <User size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Full Name
            </label>
            <input type="text" className={styles.formReadonly} value={user.name || "—"} readOnly />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <Mail size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Email
            </label>
            <input type="email" className={styles.formReadonly} value={user.email || "—"} readOnly />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <Hash size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              USN
            </label>
            <input type="text" className={styles.formReadonly} value={user.usn || "—"} readOnly />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <GitBranch size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Branch
            </label>
            <input type="text" className={styles.formReadonly} value={user.branch || "—"} readOnly />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <Calendar size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Year
            </label>
            <input type="text" className={styles.formReadonly} value={user.year ? `Year ${user.year}` : "—"} readOnly />
          </div>
        </div>

        <div style={{ display: "flex", gap: 12, marginTop: 28 }}>
          <button
            onClick={() => router.push("/auth/complete-profile")}
            className={styles.primaryBtn}
          >
            <Pencil size={16} /> Edit Profile
          </button>
          <button onClick={handleLogout} className={styles.secondaryBtn} style={{ color: "#F87171", borderColor: "rgba(239, 68, 68, 0.2)" }}>
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
