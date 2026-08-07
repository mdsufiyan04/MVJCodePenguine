"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  Code2, Clock, Trophy, Zap, ArrowRight, Calendar,
  Play, Loader2, FileQuestion, PlayCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getGlobalMyAssessments } from "@/lib/api";
import styles from "../super-admin/superAdmin.module.css";

export default function DeveloperDashboardPage() {
  const { user } = useAuth();
  const router = useRouter();

  // Active assessments
  const [activeAssessments, setActiveAssessments] = useState([]);
  const [loadingAssessments, setLoadingAssessments] = useState(true);

  useEffect(() => {
    async function fetchActive() {
      try {
        const { ok, data } = await getGlobalMyAssessments({ status: "active", page: 1, limit: 5 });
        if (ok && data?.assessments) {
          // Filter out submitted ones
          const filtered = data.assessments.filter(
            (a) => (a.my_status || a.myStatus) !== "submitted"
          );
          setActiveAssessments(filtered);
        }
      } catch {
        // Ignore
      } finally {
        setLoadingAssessments(false);
      }
    }
    fetchActive();
  }, []);

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>
          Welcome back, {user?.name?.split(" ")[0] || "Developer"} 👋
        </h1>
        <p className={styles.pageSubtitle}>
          Ready to sharpen your coding skills today?
        </p>
      </div>

      {/* Quick Stats */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59, 130, 246, 0.12)" }}>
            <Code2 size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>0</span>
          <span className={styles.statLabel}>Tests Taken</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(6, 182, 212, 0.12)" }}>
            <Clock size={20} style={{ color: "#06B6D4" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Avg Score</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(245, 158, 11, 0.12)" }}>
            <Trophy size={20} style={{ color: "#F59E0B" }} />
          </div>
          <span className={styles.statValue}>—</span>
          <span className={styles.statLabel}>Global Rank</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(168, 85, 247, 0.12)" }}>
            <Zap size={20} style={{ color: "#A855F7" }} />
          </div>
          <span className={styles.statValue}>0</span>
          <span className={styles.statLabel}>Active Streaks</span>
        </div>
      </div>

      {/* Active Assessments */}
      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Active Assessments</h2>
          <Link href="/dashboard/developer/assessments" className={styles.secondaryBtn}>
            View All <ArrowRight size={14} />
          </Link>
        </div>

        {loadingAssessments ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "40px 0" }}>
            <Loader2 size={24} className={styles.spinner} style={{ color: "#3B82F6" }} />
          </div>
        ) : activeAssessments.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}><Code2 size={40} /></div>
            <p className={styles.emptyText}>No active assessments right now</p>
            <p className={styles.emptySubtext}>Check back later or explore preparation materials</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {activeAssessments.map((a) => {
              const title = a.title || "Untitled Assessment";
              const subject = a.subject_name || a.subjectName || "";
              const duration = a.duration_minutes || a.durationMinutes || null;
              const questionCount = a.total_questions ?? a.question_count ?? a.questionCount ?? null;
              const myStatus = a.my_status || a.myStatus || "not_started";

              return (
                <div
                  key={a.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "14px 18px",
                    background: "var(--bg-secondary, rgba(255,255,255,0.02))",
                    border: "1px solid var(--border-subtle, rgba(255,255,255,0.07))",
                    borderRadius: 10,
                    transition: "border-color 0.15s",
                    gap: 16,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                      <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, color: "var(--text-primary)" }}>
                        {title}
                      </h3>
                      <span style={{
                        display: "inline-flex", alignItems: "center", gap: 3,
                        padding: "2px 8px", borderRadius: 20, fontSize: "0.7rem",
                        fontWeight: 600, background: "rgba(16,185,129,0.1)", color: "#10B981",
                      }}>
                        <PlayCircle size={10} /> Active
                      </span>
                      {myStatus === "started" || myStatus === "in_progress" ? (
                        <span style={{
                          padding: "2px 8px", borderRadius: 20, fontSize: "0.7rem",
                          fontWeight: 500, background: "rgba(245,158,11,0.08)", color: "#F59E0B",
                          border: "1px solid rgba(245,158,11,0.15)",
                        }}>
                          In Progress
                        </span>
                      ) : null}
                    </div>
                    <div style={{ display: "flex", gap: 14, fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {subject && <span>{subject}</span>}
                      {duration && (
                        <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
                          <Clock size={11} /> {duration} min
                        </span>
                      )}
                      {questionCount != null && (
                        <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
                          <FileQuestion size={11} /> {questionCount} questions
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => router.push(`/dashboard/developer/assessments/${a.id}`)}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      padding: "8px 18px", background: "rgba(16,185,129,0.12)",
                      color: "#10B981", border: "1px solid rgba(16,185,129,0.2)",
                      borderRadius: 8, fontSize: "0.85rem", fontWeight: 600,
                      cursor: "pointer", fontFamily: "inherit", flexShrink: 0,
                    }}
                  >
                    <Play size={14} />
                    {myStatus === "started" || myStatus === "in_progress" ? "Continue" : "Start"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming Deadlines */}
      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Upcoming Deadlines</h2>
          <Link href="/dashboard/developer/calendar" className={styles.secondaryBtn}>
            <Calendar size={14} /> Calendar
          </Link>
        </div>
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}><Calendar size={40} /></div>
          <p className={styles.emptyText}>No upcoming deadlines</p>
          <p className={styles.emptySubtext}>Your scheduled assessments will appear here</p>
        </div>
      </div>

      {/* Getting Started */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>Getting Started</h2>
        <div className={styles.inviteInfo}>
          <p><strong>My Assessments</strong> — View and take assessments you've been invited to or that are open to all.</p>
          <p><strong>Preparation</strong> — Practice by role, skill, or company-specific question sets.</p>
          <p><strong>Progress & Analytics</strong> — Track your performance with charts and insights.</p>
          <p><strong>Leaderboard</strong> — See how you rank globally against other developers.</p>
        </div>
      </div>
    </div>
  );
}
