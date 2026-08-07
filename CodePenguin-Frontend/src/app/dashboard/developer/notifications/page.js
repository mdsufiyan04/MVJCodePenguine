"use client";
import { Bell, ClipboardList, FileText, Clock } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

export default function DeveloperNotificationsPage() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Notifications</h1>
        <p className={styles.pageSubtitle}>Stay updated with test invites, results, and reminders.</p>
      </div>

      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>All Notifications</h2>
          <button className={styles.secondaryBtn} style={{ fontSize: "0.8rem", padding: "6px 14px" }}>
            Mark all as read
          </button>
        </div>
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><Bell size={40} /></div>
          <p className={styles.emptyText}>No notifications yet</p>
          <p className={styles.emptySubtext}>You'll receive notifications for test invites, results declared, and deadline reminders</p>
        </div>
      </div>
    </div>
  );
}
