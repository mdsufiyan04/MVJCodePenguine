"use client";
import { Trophy, Globe, Building2, Users } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

export default function DeveloperLeaderboardPage() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Leaderboard</h1>
        <p className={styles.pageSubtitle}>See how you rank against other developers.</p>
      </div>

      {/* Rank Cards */}
      <div className={styles.statsGrid} style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(245, 158, 11, 0.12)" }}>
            <Globe size={20} style={{ color: "#F59E0B" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Global Rank</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59, 130, 246, 0.12)" }}>
            <Building2 size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Org Rank</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(6, 182, 212, 0.12)" }}>
            <Users size={20} style={{ color: "#06B6D4" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Class Rank</span>
        </div>
      </div>

      {/* Top Performers */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>Top Performers</h2>
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><Trophy size={40} /></div>
          <p className={styles.emptyText}>Leaderboard data coming soon</p>
          <p className={styles.emptySubtext}>Rankings will populate as more assessments are completed</p>
        </div>
      </div>
    </div>
  );
}
