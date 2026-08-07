"use client";
import { TrendingUp, Target, Brain, BarChart3 } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

export default function DeveloperProgressPage() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Progress & Analytics</h1>
        <p className={styles.pageSubtitle}>Track your performance and identify areas for improvement.</p>
      </div>

      {/* Summary Stats */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59, 130, 246, 0.12)" }}>
            <BarChart3 size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Overall Score</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(34, 197, 94, 0.12)" }}>
            <TrendingUp size={20} style={{ color: "#22C55E" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Improvement</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(245, 158, 11, 0.12)" }}>
            <Target size={20} style={{ color: "#F59E0B" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Accuracy</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(168, 85, 247, 0.12)" }}>
            <Brain size={20} style={{ color: "#A855F7" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Weak Areas</span>
        </div>
      </div>

      {/* Performance Chart Placeholder */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>Performance Over Time</h2>
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><BarChart3 size={40} /></div>
          <p className={styles.emptyText}>No data yet</p>
          <p className={styles.emptySubtext}>Complete assessments to see your performance charts</p>
        </div>
      </div>

      {/* Subject Breakdown */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>Subject-wise Breakdown</h2>
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><Target size={40} /></div>
          <p className={styles.emptyText}>No subject data available</p>
          <p className={styles.emptySubtext}>Your strengths and weak areas will appear here after taking assessments</p>
        </div>
      </div>
    </div>
  );
}
