"use client";
import { Users, UserPlus, CalendarDays, Zap } from "lucide-react";
import styles from "./superAdmin.module.css";

const STATS = [
  { label: "Total Students", value: "248", icon: Users, color: "#3B82F6", bg: "rgba(59, 130, 246, 0.12)" },
  { label: "Total Admins", value: "5", icon: UserPlus, color: "#8B5CF6", bg: "rgba(139, 92, 246, 0.12)" },
  { label: "Total Events", value: "12", icon: CalendarDays, color: "#F59E0B", bg: "rgba(245, 158, 11, 0.12)" },
  { label: "Active Sessions", value: "34", icon: Zap, color: "#10B981", bg: "rgba(16, 185, 129, 0.12)" },
];

const ACTIVITY = [
  { text: "New student registered: Priya Sharma", time: "2 min ago", color: "#3B82F6" },
  { text: "Event 'DSA Sprint' was created", time: "1 hour ago", color: "#F59E0B" },
  { text: "Admin Rahul K. was added", time: "3 hours ago", color: "#8B5CF6" },
  { text: "CSV upload completed: 45 users mapped", time: "Yesterday", color: "#10B981" },
  { text: "Settings updated by Super Admin", time: "2 days ago", color: "#64748B" },
];

export default function SuperAdminOverview() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Dashboard Overview</h1>
        <p className={styles.pageSubtitle}>Welcome back. Here's what's happening in your organization.</p>
      </div>

      {/* Stat cards */}
      <div className={styles.statsGrid}>
        {STATS.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className={styles.statCard}>
              <div className={styles.statIcon} style={{ background: stat.bg, color: stat.color }}>
                <Icon size={20} />
              </div>
              <span className={styles.statValue}>{stat.value}</span>
              <span className={styles.statLabel}>{stat.label}</span>
            </div>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Recent Activity</h2>
        </div>
        <div className={styles.activityList}>
          {ACTIVITY.map((item, i) => (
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
