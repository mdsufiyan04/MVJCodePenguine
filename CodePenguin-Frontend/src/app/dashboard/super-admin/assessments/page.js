"use client";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "@/context/ThemeProvider";
import {
  ClipboardList,
  Plus,
  Search,
  Filter,
  Loader2,
  AlertCircle,
  Calendar,
  Users,
  Clock,
  CheckCircle2,
  Archive,
  FileEdit,
  Eye,
  Send,
  ChevronRight,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { getAssessments, publishAssessment, archiveAssessment, restoreAssessment, deleteAssessment } from "@/lib/api";
import styles from "../superAdmin.module.css";

const STATUS_CONFIG = {
  draft: { label: "Draft", color: "#F59E0B", bg: "rgba(245,158,11,0.1)" },
  scheduled: { label: "Scheduled", color: "#3B82F6", bg: "rgba(59,130,246,0.1)" },
  active: { label: "Active", color: "#10B981", bg: "rgba(16,185,129,0.1)" },
  completed: { label: "Completed", color: "#8B5CF6", bg: "rgba(139,92,246,0.1)" },
  archived: { label: "Archived", color: "#64748B", bg: "rgba(100,116,139,0.1)" },
};

export default function AssessmentsPage() {
  const router = useRouter();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [actionLoading, setActionLoading] = useState(null);

  async function fetchAssessments() {
    setLoading(true);
    try {
      const opts = {};
      if (statusFilter !== "all") opts.status = statusFilter;
      const { ok, data } = await getAssessments(opts);
      if (ok) {
        const list = Array.isArray(data.data) ? data.data : (data.assessments || data.data?.assessments || []);
        setAssessments(list);
      } else {
        setError(data?.error || data?.message || "Failed to load assessments.");
      }
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAssessments();
  }, [statusFilter]);

  const filtered = useMemo(() => {
    if (!search.trim()) return assessments;
    const q = search.toLowerCase();
    return assessments.filter((a) =>
      (a.title || "").toLowerCase().includes(q)
    );
  }, [assessments, search]);

  async function handlePublish(id) {
    setActionLoading(id);
    try {
      const { ok } = await publishAssessment(id);
      if (ok) fetchAssessments();
    } finally {
      setActionLoading(null);
    }
  }

  async function handleArchive(id) {
    setActionLoading(id);
    try {
      const { ok } = await archiveAssessment(id);
      if (ok) fetchAssessments();
    } finally {
      setActionLoading(null);
    }
  }

  async function handleDelete(id) {
    if (!confirm("Are you sure you want to delete this assessment?")) return;
    setActionLoading(id);
    try {
      const { ok } = await deleteAssessment(id);
      if (ok) fetchAssessments();
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRestore(id) {
    setActionLoading(id);
    try {
      const { ok } = await restoreAssessment(id);
      if (ok) fetchAssessments();
    } finally {
      setActionLoading(null);
    }
  }

  // Metrics
  const total = assessments.length;
  const drafts = assessments.filter((a) => a.status === "draft").length;
  const active = assessments.filter((a) => ["active", "scheduled"].includes(a.status)).length;

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.pageHeader}>
          <h1 className={styles.pageTitle}>Assessments</h1>
          <p className={styles.pageSubtitle}>Loading assessments…</p>
        </div>
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
          <Loader2 size={36} className={styles.spinner} style={{ color: "#3B82F6" }} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.pageHeader} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className={styles.pageTitle}>Assessments</h1>
          <p className={styles.pageSubtitle}>Create, manage, and publish assessments for students</p>
        </div>
        <button
          onClick={() => router.push("/dashboard/super-admin/assessments/create")}
          style={createBtnStyle}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
        >
          <Plus size={18} />
          New Assessment
        </button>
      </div>

      {/* Metrics */}
      <div className={styles.statsGrid} style={{ marginBottom: 24 }}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59,130,246,0.12)" }}>
            <ClipboardList size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>{total}</span>
          <span className={styles.statLabel}>Total</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(245,158,11,0.12)" }}>
            <FileEdit size={20} style={{ color: "#F59E0B" }} />
          </div>
          <span className={styles.statValue}>{drafts}</span>
          <span className={styles.statLabel}>Drafts</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(16,185,129,0.12)" }}>
            <CheckCircle2 size={20} style={{ color: "#10B981" }} />
          </div>
          <span className={styles.statValue}>{active}</span>
          <span className={styles.statLabel}>Active/Scheduled</span>
        </div>
      </div>

      {error && (
        <div style={{ ...getCardStyle(isLight), borderLeft: "3px solid #F87171", marginBottom: 16, padding: "12px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#F87171" }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Search + Status Filter */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, marginBottom: 24, alignItems: "center" }}>
        <div style={{ position: "relative" }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "#64748B", pointerEvents: "none" }} />
          <input
            type="text"
            placeholder="Search assessments…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={getInputStyle(isLight)}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={getSelectStyle(isLight)}>
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="scheduled">Scheduled</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Assessment List */}
      {filtered.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.map((a) => {
            const sc = STATUS_CONFIG[a.status] || STATUS_CONFIG.draft;
            const isLoading = actionLoading === a.id;
            return (
              <div key={a.id} style={getCardStyle(isLight)}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
                  {/* Left */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                      <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>
                        {a.title}
                      </h3>
                      <span style={{
                        padding: "3px 10px",
                        borderRadius: 20,
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        background: sc.bg,
                        color: sc.color,
                      }}>
                        {sc.label}
                      </span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: "0.82rem", color: isLight ? "#4a5568" : "#94A3B8" }}>
                      {a.start_time && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <Calendar size={13} />
                          {new Date(a.start_time).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                        </span>
                      )}
                      {a.duration_minutes && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <Clock size={13} />
                          {a.duration_minutes} min
                        </span>
                      )}
                      {(a.question_count || a.total_questions) != null && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <ClipboardList size={13} />
                          {a.question_count || a.total_questions} questions
                        </span>
                      )}
                      {(a.invitee_count || a.total_invitees) != null && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <Users size={13} />
                          {a.invitee_count || a.total_invitees} invitees
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                    <button
                      onClick={() => router.push(`/dashboard/super-admin/assessments/${a.id}`)}
                      style={actionBtnStyle}
                      title="View"
                    >
                      <Eye size={15} />
                    </button>
                    {["draft", "scheduled"].includes(a.status) && (
                      <button
                        onClick={() => router.push(`/dashboard/super-admin/assessments/create?edit=${a.id}`)}
                        style={actionBtnStyle}
                        title="Edit"
                      >
                        <FileEdit size={15} />
                      </button>
                    )}
                    {a.status === "draft" && (
                      <button
                        onClick={() => handlePublish(a.id)}
                        disabled={isLoading}
                        style={{ ...actionBtnStyle, color: "#10B981", borderColor: "rgba(16,185,129,0.2)" }}
                        title="Publish"
                      >
                        <Send size={15} />
                      </button>
                    )}
                    {["scheduled", "active"].includes(a.status) && (
                      <button
                        onClick={() => handleArchive(a.id)}
                        disabled={isLoading}
                        style={{ ...actionBtnStyle, color: "#64748B", borderColor: "rgba(100,116,139,0.2)" }}
                        title="Archive"
                      >
                        <Archive size={15} />
                      </button>
                    )}
                    {a.status === "archived" && (
                      <button
                        onClick={() => handleRestore(a.id)}
                        disabled={isLoading}
                        style={{ ...actionBtnStyle, color: "#F59E0B", borderColor: "rgba(245,158,11,0.2)" }}
                        title="Restore"
                      >
                        <RotateCcw size={15} />
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(a.id)}
                      disabled={isLoading}
                      style={{ ...actionBtnStyle, color: "#F87171", borderColor: "rgba(239,68,68,0.2)" }}
                      title="Delete"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ ...getCardStyle(isLight), textAlign: "center", padding: "48px 20px" }}>
          <ClipboardList size={48} style={{ color: isLight ? "#a0aec0" : "#334155", marginBottom: 12 }} />
          <p style={{ color: isLight ? "#4a5568" : "#94A3B8", margin: 0, fontSize: "0.95rem" }}>
            {search || statusFilter !== "all"
              ? "No assessments match your filters."
              : "No assessments created yet. Click \"New Assessment\" to get started."}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Styles ──

function getCardStyle(isLight) {
  return {
    background: isLight ? "#ffffff" : "rgba(255,255,255,0.02)",
    border: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.07)",
    borderRadius: 12,
    padding: "16px 20px",
  };
}

const createBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  padding: "10px 20px",
  background: "linear-gradient(135deg, #3B82F6, #8B5CF6)",
  color: "#fff",
  border: "none",
  borderRadius: 10,
  fontSize: "0.88rem",
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  transition: "opacity 0.15s",
};

function getInputStyle(isLight) {
  return {
    width: "100%",
    padding: "9px 12px 9px 34px",
    background: isLight ? "#f7fafc" : "rgba(255,255,255,0.04)",
    border: isLight ? "1px solid rgba(0,0,0,0.12)" : "1px solid rgba(255,255,255,0.1)",
    borderRadius: 8,
    color: isLight ? "#1a202c" : "#E2E8F0",
    fontSize: "0.85rem",
    outline: "none",
    fontFamily: "inherit",
  };
}

function getSelectStyle(isLight) {
  return {
    padding: "9px 12px",
    background: isLight ? "#ffffff" : "#1E293B",
    border: isLight ? "1px solid rgba(0,0,0,0.12)" : "1px solid rgba(255,255,255,0.1)",
    borderRadius: 8,
    color: isLight ? "#1a202c" : "#E2E8F0",
    fontSize: "0.85rem",
    outline: "none",
    fontFamily: "inherit",
    cursor: "pointer",
    width: 160,
  };
}

const actionBtnStyle = {
  background: "rgba(59,130,246,0.08)",
  color: "#3B82F6",
  border: "1px solid rgba(59,130,246,0.15)",
  borderRadius: 8,
  padding: "8px 10px",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "all 0.15s",
  fontFamily: "inherit",
};
