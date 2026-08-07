"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardList, Search, Clock, Play, CheckCircle2,
  Loader2, PlayCircle, ChevronRight, Calendar, Lock,
  FileQuestion, Award,
} from "lucide-react";
import { getGlobalMyAssessments } from "@/lib/api";
import styles from "../../super-admin/superAdmin.module.css";

/* ── Tabs ── */
const TABS = [
  { key: "active", label: "Active", icon: PlayCircle },
  { key: "scheduled", label: "Upcoming", icon: Clock },
  { key: "closed", label: "Closed", icon: CheckCircle2 },
];

/* ── Normalise camelCase / snake_case fields from API ── */
function normalizeAssessment(a) {
  return {
    id: a.id,
    title: a.title,
    description: a.description,
    status: a.status,
    start_time: a.start_time || a.startTime || null,
    end_time: a.end_time || a.endTime || null,
    duration_minutes: a.duration_minutes || a.durationMinutes || null,
    total_questions: a.total_questions ?? a.question_count ?? a.questionCount ?? null,
    subject_name: a.subject_name || a.subjectName || null,
    my_status: a.my_status || a.myStatus || null,         // "not_started" | "invited" | "started"
    is_open_to_all: a.is_open_to_all ?? a.isOpenToAll ?? null,
    started_at: a.started_at || a.startedAt || null,
  };
}

/* ── Status config ── */
const STATUS_CONFIG = {
  active: { label: "Active", color: "#10B981", bg: "rgba(16,185,129,0.1)", icon: PlayCircle },
  scheduled: { label: "Upcoming", color: "#F59E0B", bg: "rgba(245,158,11,0.1)", icon: Clock },
  closed: { label: "Closed", color: "#8B5CF6", bg: "rgba(139,92,246,0.1)", icon: CheckCircle2 },
  expired: { label: "Expired", color: "#64748B", bg: "rgba(100,116,139,0.1)", icon: Lock },
  invited: { label: "Invited", color: "#3B82F6", bg: "rgba(59,130,246,0.1)", icon: ClipboardList },
};

const MY_STATUS_CONFIG = {
  not_started: { label: "Not Started", color: "#94A3B8" },
  invited: { label: "Invited", color: "#3B82F6" },
  started: { label: "In Progress", color: "#F59E0B" },
  in_progress: { label: "In Progress", color: "#F59E0B" },
  submitted: { label: "Submitted", color: "#10B981" },
};

function getComputedStatus(a) {
  // If student has submitted, it's completed regardless of time window
  const myStatus = a.my_status;
  if (myStatus === "submitted") return "closed";

  const now = new Date();
  const start = a.start_time ? new Date(a.start_time) : null;
  const end = a.end_time ? new Date(a.end_time) : null;
  if (end && now > end) return "expired";
  if (start && now < start) return "scheduled";
  if (start && end && now >= start && now <= end) return "active";
  return a.status || "invited";
}

function canStart(a) {
  // Block if already submitted
  if (a.my_status === "submitted") return false;
  const s = getComputedStatus(a);
  return s === "active" || s === "invited";
}

export default function DeveloperAssessmentsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("active");
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [assessments, setAssessments] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setSearchDebounced(search), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchAssessments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Backend only supports status=active|scheduled
      // For "closed" tab we fetch active assessments and filter by myStatus=submitted
      const apiStatus = activeTab === "closed" ? "active" : activeTab;
      const params = { status: apiStatus, page, limit: 100 };

      const { ok, data } = await getGlobalMyAssessments(params);

      if (ok) {
        const raw = data?.assessments || [];
        let normalized = raw.map(normalizeAssessment);

        if (activeTab === "closed") {
          // Show only submitted assessments in the closed tab
          normalized = normalized.filter(
            (a) => a.my_status === "submitted" || a.my_status === "completed"
          );
        } else if (activeTab === "active") {
          // Filter OUT submitted assessments from the active tab
          normalized = normalized.filter(
            (a) => a.my_status !== "submitted" && a.my_status !== "completed"
          );
        }

        setAssessments(normalized);
        setTotal(normalized.length);
      } else {
        setError(data?.message || "Failed to load assessments");
        setAssessments([]);
      }
    } catch (err) {
      setError("Network error. Please try again.");
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page]);

  useEffect(() => {
    fetchAssessments();
  }, [fetchAssessments]);

  // Reset page on tab change
  useEffect(() => {
    setPage(1);
  }, [activeTab, searchDebounced]);

  const totalPages = Math.ceil(total / 20);

  // Client-side search filter (API doesn't support search param for /my)
  const filtered = searchDebounced
    ? assessments.filter(
        (a) =>
          (a.title || "").toLowerCase().includes(searchDebounced.toLowerCase()) ||
          (a.description || "").toLowerCase().includes(searchDebounced.toLowerCase()) ||
          (a.subject_name || "").toLowerCase().includes(searchDebounced.toLowerCase())
      )
    : assessments;

  // Stats
  const activeCount = assessments.filter((a) => getComputedStatus(a) === "active").length;
  const startedCount = assessments.filter((a) => a.my_status === "started").length;

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>My Assessments</h1>
        <p className={styles.pageSubtitle}>
          Track and manage all your assessments in one place.
        </p>
      </div>

      {/* Stats */}
      <div className={styles.statsGrid} style={{ marginBottom: 24 }}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59,130,246,0.12)" }}>
            <ClipboardList size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>{total}</span>
          <span className={styles.statLabel}>Total</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(16,185,129,0.12)" }}>
            <PlayCircle size={20} style={{ color: "#10B981" }} />
          </div>
          <span className={styles.statValue}>{activeCount}</span>
          <span className={styles.statLabel}>Active Now</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(245,158,11,0.12)" }}>
            <Clock size={20} style={{ color: "#F59E0B" }} />
          </div>
          <span className={styles.statValue}>{startedCount}</span>
          <span className={styles.statLabel}>In Progress</span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={activeTab === tab.key ? styles.primaryBtn : styles.secondaryBtn}
            style={{ fontSize: "0.82rem", padding: "8px 16px" }}
          >
            <tab.icon size={14} /> {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className={styles.sectionCard}>
        <div style={{ display: "flex", gap: 12, marginBottom: 20, alignItems: "center" }}>
          <div style={{ flex: 1, position: "relative" }}>
            <Search
              size={16}
              style={{
                position: "absolute", left: 14, top: "50%",
                transform: "translateY(-50%)", color: "#64748B",
              }}
            />
            <input
              type="text"
              className={styles.formInput}
              placeholder="Search by title, description or subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 40 }}
            />
          </div>
          {!loading && (
            <span style={{ fontSize: "0.82rem", color: "#64748B", whiteSpace: "nowrap" }}>
              {filtered.length} result{filtered.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {/* Loading */}
        {loading && (
          <div className={styles.emptyState}>
            <Loader2 size={32} className={styles.spinner} style={{ color: "#3B82F6" }} />
            <p className={styles.emptyText} style={{ marginTop: 12 }}>Loading assessments...</p>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className={styles.emptyState}>
            <p className={styles.emptyText} style={{ color: "#F87171" }}>{error}</p>
            <button onClick={fetchAssessments} className={styles.primaryBtn} style={{ marginTop: 12 }}>
              Retry
            </button>
          </div>
        )}

        {/* Empty */}
        {!loading && !error && filtered.length === 0 && (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}><ClipboardList size={40} /></div>
            <p className={styles.emptyText}>
              No {TABS.find((t) => t.key === activeTab)?.label.toLowerCase()} assessments
            </p>
            <p className={styles.emptySubtext}>
              {activeTab === "active" && "Your live assessments will appear here when available"}
              {activeTab === "scheduled" && "Upcoming assessments will show up here once scheduled"}
            </p>
          </div>
        )}

        {/* Assessment Cards */}
        {!loading && !error && filtered.length > 0 && (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {filtered.map((a) => {
                const status = getComputedStatus(a);
                const sc = STATUS_CONFIG[status] || STATUS_CONFIG.invited;
                const StatusIcon = sc.icon;
                // Never allow starting from the Closed tab
                const startable = activeTab === "closed" ? false : canStart(a);
                const myStatusInfo = MY_STATUS_CONFIG[a.my_status] || null;

                return (
                  <div key={a.id} style={cardStyle}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {/* Title + Badge Row */}
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
                          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)" }}>
                            {a.title || "Untitled"}
                          </h3>
                          {activeTab === "closed" ? (
                            <span style={{
                              display: "inline-flex", alignItems: "center", gap: 4,
                              padding: "3px 10px", borderRadius: 20, fontSize: "0.75rem",
                              fontWeight: 600, background: "rgba(16,185,129,0.1)", color: "#10B981",
                            }}>
                              <CheckCircle2 size={12} />
                              Completed
                            </span>
                          ) : (
                            <span style={{
                              display: "inline-flex", alignItems: "center", gap: 4,
                              padding: "3px 10px", borderRadius: 20, fontSize: "0.75rem",
                              fontWeight: 600, background: sc.bg, color: sc.color,
                            }}>
                              <StatusIcon size={12} />
                              {sc.label}
                            </span>
                          )}
                          {activeTab !== "closed" && myStatusInfo && (
                            <span style={{
                              padding: "3px 10px", borderRadius: 20, fontSize: "0.72rem",
                              fontWeight: 500, background: "rgba(148,163,184,0.08)",
                              color: myStatusInfo.color, border: `1px solid ${myStatusInfo.color}22`,
                            }}>
                              {myStatusInfo.label}
                            </span>
                          )}
                          {a.is_open_to_all && (
                            <span style={{
                              padding: "2px 8px", borderRadius: 20, fontSize: "0.7rem",
                              fontWeight: 500, background: "rgba(16,185,129,0.06)",
                              color: "#10B981", border: "1px solid rgba(16,185,129,0.15)",
                            }}>
                              Open to all
                            </span>
                          )}
                        </div>

                        {/* Subject */}
                        {a.subject_name && (
                          <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", margin: "0 0 6px" }}>
                            {a.subject_name}
                          </p>
                        )}

                        {/* Meta row */}
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                          {a.start_time && (
                            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <Calendar size={13} />
                              {new Date(a.start_time).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                              {" at "}
                              {new Date(a.start_time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          )}
                          {a.duration_minutes && (
                            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <Clock size={13} />
                              {a.duration_minutes} min
                            </span>
                          )}
                          {a.total_questions != null && (
                            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <FileQuestion size={13} />
                              {a.total_questions} questions
                            </span>
                          )}
                        </div>

                        {/* Description */}
                        {a.description && (
                          <p style={{ margin: "8px 0 0", fontSize: "0.84rem", color: "#64748B", lineHeight: 1.4 }}>
                            {a.description.length > 120 ? a.description.slice(0, 120) + "…" : a.description}
                          </p>
                        )}
                      </div>

                      {/* Action */}
                      <div style={{ flexShrink: 0 }}>
                        {startable ? (
                          <button
                            onClick={() => router.push(`/dashboard/developer/assessments/${a.id}`)}
                            style={startBtnStyle}
                            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
                            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
                          >
                            <Play size={14} />
                            {a.my_status === "started" ? "Continue" : "Start"}
                          </button>
                        ) : status === "closed" ? (
                          <button
                            onClick={() => router.push(`/dashboard/developer/assessments/${a.id}`)}
                            style={viewBtnStyle}
                          >
                            View <ChevronRight size={14} />
                          </button>
                        ) : status === "scheduled" ? (
                          <span style={{
                            display: "inline-flex", alignItems: "center", gap: 4,
                            padding: "6px 14px", borderRadius: 8, fontSize: "0.82rem",
                            color: "#F59E0B", background: "rgba(245,158,11,0.08)",
                            border: "1px solid rgba(245,158,11,0.15)",
                          }}>
                            <Calendar size={12} /> Upcoming
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.82rem", color: "#64748B" }}>
                            Closed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 20 }}>
                <button
                  className={styles.secondaryBtn}
                  style={{ padding: "6px 14px", fontSize: "0.8rem" }}
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Previous
                </button>
                <span style={{ display: "flex", alignItems: "center", fontSize: "0.85rem", color: "#94A3B8" }}>
                  Page {page} of {totalPages}
                </span>
                <button
                  className={styles.secondaryBtn}
                  style={{ padding: "6px 14px", fontSize: "0.8rem" }}
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next →
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Styles ──

const cardStyle = {
  background: "var(--bg-secondary, rgba(255,255,255,0.02))",
  border: "1px solid var(--border-subtle, rgba(255,255,255,0.07))",
  borderRadius: 12,
  padding: "16px 20px",
  transition: "border-color 0.15s",
};

const startBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  padding: "10px 20px",
  background: "linear-gradient(135deg, #10B981, #059669)",
  color: "#fff",
  border: "none",
  borderRadius: 10,
  fontSize: "0.88rem",
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  transition: "opacity 0.15s",
};

const viewBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "8px 16px",
  background: "rgba(139,92,246,0.1)",
  color: "#A78BFA",
  border: "1px solid rgba(139,92,246,0.2)",
  borderRadius: 8,
  fontSize: "0.85rem",
  fontWeight: 500,
  cursor: "pointer",
  fontFamily: "inherit",
};
