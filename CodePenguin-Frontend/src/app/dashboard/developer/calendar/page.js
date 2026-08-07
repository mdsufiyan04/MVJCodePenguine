"use client";
import { CalendarDays, Clock } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

export default function DeveloperCalendarPage() {
  const today = new Date();
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Calendar</h1>
        <p className={styles.pageSubtitle}>
          {months[today.getMonth()]} {today.getFullYear()} — Assessment schedule & deadlines
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <div className={styles.sectionCard}>
          <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>
            <CalendarDays size={18} style={{ display: "inline", verticalAlign: "-3px", marginRight: 8 }} />
            Upcoming Assessments
          </h2>
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}><CalendarDays size={40} /></div>
            <p className={styles.emptyText}>No upcoming assessments</p>
            <p className={styles.emptySubtext}>Scheduled tests will appear here</p>
          </div>
        </div>

        <div className={styles.sectionCard}>
          <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>
            <Clock size={18} style={{ display: "inline", verticalAlign: "-3px", marginRight: 8 }} />
            Deadlines
          </h2>
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}><Clock size={40} /></div>
            <p className={styles.emptyText}>No deadlines</p>
            <p className={styles.emptySubtext}>Assessment deadlines will show up here</p>
          </div>
        </div>
      </div>
    </div>
  );
}
