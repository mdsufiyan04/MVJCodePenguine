"use client";
import { Users, ClipboardList, CheckCircle, Clock } from "lucide-react";
import styles from "../super-admin/superAdmin.module.css";

const STATS = [
  { label: "Total Assessments", value: "8", icon: ClipboardList, color: "rgba(59, 130, 246, 0.12)", iconColor: "#3B82F6" },
  { label: "Students Attempted", value: "156", icon: Users, color: "rgba(168, 85, 247, 0.12)", iconColor: "#A855F7" },
  { label: "Completed", value: "142", icon: CheckCircle, color: "rgba(34, 197, 94, 0.12)", iconColor: "#22C55E" },
  { label: "Pending Review", value: "14", icon: Clock, color: "rgba(245, 158, 11, 0.12)", iconColor: "#F59E0B" },
];

const RECENT_ACTIVITY = [
  { text: "New submission: DSA Assessment by Priya S.", time: "5 min ago", color: "#3B82F6" },
  { text: "Assessment 'Python Basics' completed by 12 students", time: "1 hour ago", color: "#22C55E" },
  { text: "New assessment 'OOP Concepts' created", time: "3 hours ago", color: "#A855F7" },
  { text: "Results published for 'SQL Fundamentals'", time: "Yesterday", color: "#F59E0B" },
  { text: "Assessment 'Web Development' scheduled", time: "2 days ago", color: "#64748B" },
];

export default function AdminDashboard() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Dashboard</h1>
        <p className={styles.pageSubtitle}>Welcome back. Here's an overview of your assessments.</p>
      </div>

      {/* Stats */}
      <div className={styles.statsGrid}>
        {STATS.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className={styles.statCard}>
              <div className={styles.statIcon} style={{ background: stat.color }}>
                <Icon size={20} style={{ color: stat.iconColor }} />
              </div>
              <span className={styles.statValue}>{stat.value}</span>
              <span className={styles.statLabel}>{stat.label}</span>
            </div>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>Recent Activity</h2>
        <div className={styles.activityList}>
          {RECENT_ACTIVITY.map((item, i) => (
            <div key={i} className={styles.activityItem}>
              <div className={styles.activityDot} style={{ background: item.color }} />
              <span className={styles.activityText}>{item.text}</span>
              <span className={styles.activityTime}>{item.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
