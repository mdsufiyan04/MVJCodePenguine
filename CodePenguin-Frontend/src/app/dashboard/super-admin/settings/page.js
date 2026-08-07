"use client";
import { useState, useEffect } from "react";
import { Building2, Globe, Mail } from "lucide-react";
import { getUser, getOrganizations } from "@/lib/auth";
import styles from "../superAdmin.module.css";

export default function SettingsPage() {
  const [user, setUser] = useState(null);
  const [org, setOrg] = useState(null);

  useEffect(() => {
    const userData = getUser();
    setUser(userData);

    // Get the super_admin org from localStorage
    const orgs = getOrganizations();
    const superAdminOrg = orgs.find((o) => o.role === "super_admin");
    if (superAdminOrg) {
      setOrg(superAdminOrg);
    }
  }, []);

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Settings</h1>
        <p className={styles.pageSubtitle}>Manage your organization's configuration and preferences.</p>
      </div>

      {/* Organization Info */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 24 }}>Organization Details</h2>

        <div className={styles.settingsGrid}>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <Building2 size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Organization Name
            </label>
            <input
              type="text"
              className={styles.formReadonly}
              value={org?.name || "—"}
              readOnly
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel}>
              <Globe size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Organization Slug
            </label>
            <input
              type="text"
              className={styles.formReadonly}
              value={org?.slug || "—"}
              readOnly
            />
          </div>

          <div className={`${styles.formGroup} ${styles.settingsFull}`}>
            <label className={styles.formLabel}>
              <Mail size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              Contact Email
            </label>
            <input
              type="email"
              className={styles.formReadonly}
              value={user?.email || "—"}
              readOnly
            />
          </div>
        </div>
      </div>
    </div>
  );
}
