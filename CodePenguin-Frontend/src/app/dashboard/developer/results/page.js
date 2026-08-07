"use client";
import { FileText, Download, Eye } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

export default function DeveloperResultsPage() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Results</h1>
        <p className={styles.pageSubtitle}>View detailed results from your assessments.</p>
      </div>

      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Result History</h2>
          <button className={styles.secondaryBtn}>
            <Download size={14} /> Download Report
          </button>
        </div>

        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><FileText size={40} /></div>
          <p className={styles.emptyText}>No results yet</p>
          <p className={styles.emptySubtext}>Complete assessments to see your detailed results and scores here</p>
        </div>
      </div>
    </div>
  );
}
