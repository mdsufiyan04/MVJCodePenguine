"use client";
import { Briefcase, Sparkles, Building2, FileQuestion } from "lucide-react";
import styles from "../../super-admin/superAdmin.module.css";

const PREP_CATEGORIES = [
  {
    title: "Role-Based Prep",
    description: "Prepare for specific job roles like Backend Developer, Data Analyst, DevOps Engineer, etc.",
    icon: Briefcase,
    color: "#3B82F6",
    status: "Coming Soon",
  },
  {
    title: "Skill-Based Prep",
    description: "Practice topic-wise: DSA, SQL, OOP, System Design, and more.",
    icon: Sparkles,
    color: "#06B6D4",
    status: "Coming Soon",
  },
  {
    title: "Company-Specific Prep",
    description: "Practice curated question sets from top companies like Google, Amazon, Microsoft.",
    icon: Building2,
    color: "#F59E0B",
    status: "Coming Soon",
  },
  {
    title: "Mock Tests",
    description: "Take timed, full-length mock tests to simulate real assessments.",
    icon: FileQuestion,
    color: "#A855F7",
    status: "Coming Soon",
  },
];

export default function DeveloperPreparationPage() {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Preparation</h1>
        <p className={styles.pageSubtitle}>Choose a preparation path to sharpen your skills.</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 20 }}>
        {PREP_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <div key={cat.title} className={styles.sectionCard} style={{ cursor: "pointer", transition: "all 0.2s" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
                <div className={styles.statIcon} style={{ background: `${cat.color}1A` }}>
                  <Icon size={20} style={{ color: cat.color }} />
                </div>
                <div>
                  <h3 style={{ fontSize: "1rem", fontWeight: 600, color: "#E2E8F0", margin: 0 }}>{cat.title}</h3>
                  <span
                    className={cat.status === "Available" ? styles.badgeGreen : styles.badgeOrange}
                    style={{ marginTop: 4 }}
                  >
                    {cat.status}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: "0.88rem", color: "#94A3B8", lineHeight: 1.6, margin: 0 }}>
                {cat.description}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
