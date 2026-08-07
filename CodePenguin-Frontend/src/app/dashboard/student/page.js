"use client";
import { Code2, Clock, Trophy } from "lucide-react";
import styles from "../super-admin/superAdmin.module.css";

export default function StudentDashboardPage() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Dashboard</h1>
        <p className={styles.pageSubtitle}>
          Welcome back! Ready to ace your next assessment?
        </p>
      </div>

      {/* Stats */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div
            className={styles.statIcon}
            style={{ background: "rgba(59, 130, 246, 0.12)" }}
          >
            <Code2 size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>0</span>
          <span className={styles.statLabel}>Assessments Taken</span>
        </div>
        <div className={styles.statCard}>
          <div
            className={styles.statIcon}
            style={{ background: "rgba(6, 182, 212, 0.12)" }}
          >
            <Clock size={20} style={{ color: "#06B6D4" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Avg. Time</span>
        </div>
        <div className={styles.statCard}>
          <div
            className={styles.statIcon}
            style={{ background: "rgba(245, 158, 11, 0.12)" }}
          >
            <Trophy size={20} style={{ color: "#F59E0B" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Best Score</span>
        </div>
      </div>

      {/* Placeholder for upcoming content */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>
          Getting Started
        </h2>
        <div className={styles.inviteInfo}>
          <p>
            <strong>Skill Prep</strong> — Practice topic-wise questions to build
            your fundamentals.
          </p>
          <p>
            <strong>Role Prep</strong> — Prepare for specific job roles like
            Backend Developer, Data Analyst, etc.
          </p>
          <p>
            <strong>Company Prep</strong> — Practice curated question sets from
            top companies.
          </p>
          <p>
            <strong>My Assessments</strong> — View and take assessments assigned
            by your organization.
          </p>
        </div>
      </div>
    </div>
  );
}
