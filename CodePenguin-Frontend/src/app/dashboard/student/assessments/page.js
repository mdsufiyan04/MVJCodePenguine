"use client";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Loader2,
  AlertCircle,
  Calendar,
  Clock,
  PlayCircle,
  CheckCircle2,
  Lock,
  Search,
  FileText,
} from "lucide-react";
import { getMyAssessments, getGlobalMyAssessments } from "@/lib/api";
import { getOrgConfig } from "@/lib/localStorageUtils";
import { useTheme } from "@/context/ThemeProvider";
import s from "./assessments.module.css";

/* ────────────────── helpers ────────────────── */
function isOrgContext() {
  if (typeof window === "undefined") return false;
  try {
    const orgConfig = getOrgConfig();
    if (orgConfig?.id || orgConfig?.org_id || orgConfig?.orgId) return true;
  } catch { /* ignore */ }
  try {
    const stored = sessionStorage.getItem("org_config");
    if (stored && JSON.parse(stored)?.id) return true;
  } catch { /* ignore */ }
  try {
    const parts = window.location.hostname.split(".");
    if (parts.length >= 3 && parts[0] !== "www") return true;
  } catch { /* ignore */ }
  return false;
}

function normalizeAssessment(a) {
  return {
    id: a.id,
    title: a.title,
    description: a.description,
    status: a.status,
    start_time: a.starts_at || a.start_time || a.startTime || null,
    end_time: a.ends_at || a.end_time || a.endTime || null,
    duration_minutes: a.duration_minutes || a.durationMinutes || null,
    total_questions: a.total_questions ?? a.question_count ?? a.questionCount ?? null,
    attempt_status: a.invitee_status || a.attempt_status || a.myStatus || null,
    subject_name: a.subject_name || a.subjectName || null,
    open_to_all: a.open_to_all || a.openToAll || false,
  };
}

/* ────────────────── status helpers ────────────────── */
function getAssessmentStatus(a) {
  if (a.attempt_status === "completed" || a.status === "completed") return "completed";
  if (a.attempt_status === "in_progress") return "in_progress";
  const now = new Date();
  const start = a.start_time ? new Date(a.start_time) : null;
  const end = a.end_time ? new Date(a.end_time) : null;
  if (end && now > end) return "expired";
  if (start && now < start) return "scheduled";
  if (start && end && now >= start && now <= end) return "active";
  return a.status || "active";
}

function getTabKey(a) {
  const st = getAssessmentStatus(a);
  if (st === "in_progress") return "in_progress";
  if (st === "scheduled") return "upcoming";
  if (st === "expired" || st === "completed") return "closed";
  return "active";
}

const STATUS_CONFIG = {
  in_progress: { label: "In Progress", color: "#F59E0B", bg: "rgba(245,158,11,0.1)", icon: Clock },
  invited:     { label: "Active",      color: "#10B981", bg: "rgba(16,185,129,0.1)", icon: PlayCircle },
  active:      { label: "Active",      color: "#10B981", bg: "rgba(16,185,129,0.1)", icon: PlayCircle },
  scheduled:   { label: "Upcoming",    color: "#3B82F6", bg: "rgba(59,130,246,0.1)", icon: Calendar },
  completed:   { label: "Completed",   color: "#8B5CF6", bg: "rgba(139,92,246,0.1)", icon: CheckCircle2 },
  expired:     { label: "Expired",     color: "#64748B", bg: "rgba(100,116,139,0.1)", icon: Lock },
};

const TABS = [
  { key: "active",      label: "Active",      icon: PlayCircle },
  { key: "in_progress", label: "In Progress",  icon: Clock },
  { key: "upcoming",    label: "Upcoming",     icon: Calendar },
  { key: "closed",      label: "Closed",       icon: CheckCircle2 },
];

/* ────────────────── component ────────────────── */
export default function StudentAssessmentsPage() {
  const router = useRouter();
  const { theme } = useTheme();

  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [activeTab, setActiveTab]     = useState("active");
  const [search, setSearch]           = useState("");

  useEffect(() => {
    async function fetchData() {
      try {
        const inOrg = isOrgContext();
        const { ok, data } = inOrg
          ? await getMyAssessments()
          : await getGlobalMyAssessments();
        if (ok) {
          const raw = data.assessments || data || [];
          setAssessments(raw.map(normalizeAssessment));
        } else {
          setError(data?.message || "Failed to load assessments.");
        }
      } catch {
        setError("Network error.");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  /* ── Counts ── */
  const totalCount      = assessments.length;
  const activeNowCount  = assessments.filter((a) => getAssessmentStatus(a) === "active").length;
  const inProgressCount = assessments.filter((a) => getAssessmentStatus(a) === "in_progress").length;

  /* ── Tab counts ── */
  const tabCounts = useMemo(() => {
    const counts = { active: 0, in_progress: 0, upcoming: 0, closed: 0 };
    assessments.forEach((a) => {
      const tk = getTabKey(a);
      if (counts[tk] !== undefined) counts[tk]++;
    });
    return counts;
  }, [assessments]);

  /* ── Filtered + searched list ── */
  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assessments
      .filter((a) => getTabKey(a) === activeTab)
      .filter((a) => {
        if (!q) return true;
        return (
          a.title?.toLowerCase().includes(q) ||
          a.description?.toLowerCase().includes(q) ||
          a.subject_name?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order = { in_progress: 0, active: 1, invited: 1, scheduled: 2, expired: 3, completed: 4 };
        const sa = order[getAssessmentStatus(a)] ?? 5;
        const sb = order[getAssessmentStatus(b)] ?? 5;
        if (sa !== sb) return sa - sb;
        return new Date(b.start_time || 0) - new Date(a.start_time || 0);
      });
  }, [assessments, activeTab, search]);

  /* ── Stats config ── */
  const stats = [
    { label: "Total",       value: totalCount,      icon: ClipboardList, color: "#3B82F6", bg: "rgba(59,130,246,0.12)" },
    { label: "Active Now",  value: activeNowCount,  icon: PlayCircle,    color: "#10B981", bg: "rgba(16,185,129,0.12)" },
    { label: "In Progress", value: inProgressCount, icon: Clock,         color: "#F59E0B", bg: "rgba(245,158,11,0.12)" },
  ];

  /* ── Loading state ── */
  if (loading) {
    return (
      <div className={s.page}>
        <div className={s.header}>
          <h1 className={s.title}>My Assessments</h1>
          <p className={s.subtitle}>Loading your assessments…</p>
        </div>
        <div className={s.loadingWrap}>
          {[1, 2, 3].map((i) => (
            <div key={i} className={s.skeleton} style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={s.page}>
      {/* ── Header ── */}
      <div className={s.header}>
        <h1 className={s.title}>My Assessments</h1>
        <p className={s.subtitle}>Track and manage all your assessments in one place</p>
      </div>

      {/* ── Error ── */}
      {error && (
        <div className={s.error}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Stat Cards ── */}
      <div className={s.statsRow}>
        {stats.map((st) => {
          const Icon = st.icon;
          return (
            <div className={s.statCard} key={st.label}>
              <div className={s.statIconWrap} style={{ background: st.bg }}>
                <Icon size={22} style={{ color: st.color }} />
              </div>
              <div className={s.statInfo}>
                <span className={s.statValue}>{st.value}</span>
                <span className={s.statLabel}>{st.label}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Tabs ── */}
      <div className={s.tabRow}>
        {TABS.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={isActive ? s.tabActive : s.tab}
            >
              <Icon size={14} />
              {label}
              {tabCounts[key] > 0 && (
                <span className={isActive ? s.tabCountActive : s.tabCountDefault}>
                  {tabCounts[key]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Search ── */}
      <div className={s.searchBar}>
        <Search size={16} style={{ color: "var(--text-secondary, #94A3B8)", flexShrink: 0 }} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title, description or subject…"
          className={s.searchInput}
        />
        <span className={s.searchCount}>
          {displayed.length} result{displayed.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* ── Assessment List ── */}
      {displayed.length > 0 ? (
        <div className={s.cardList}>
          {displayed.map((a, idx) => {
            const status    = getAssessmentStatus(a);
            const sc        = STATUS_CONFIG[status] || STATUS_CONFIG.active;
            const StatusIcon = sc.icon;
            const isInProgress = status === "in_progress";
            const isStartable  = status === "active" || status === "invited" || isInProgress;
            const isExpired    = status === "expired";
            const isCompleted  = status === "completed";

            return (
              <div
                key={a.id}
                className={isInProgress ? s.cardInProgress : s.card}
                style={{ animationDelay: `${0.05 * idx}s` }}
              >
                {/* Left */}
                <div className={s.cardLeft}>
                  {/* Title row */}
                  <div className={s.titleRow}>
                    <span className={s.assessmentTitle}>{a.title}</span>

                    {/* Status badge */}
                    <span className={s.badge} style={{ background: sc.bg, color: sc.color }}>
                      <StatusIcon size={11} /> {sc.label}
                    </span>

                    {/* Expired badge */}
                    {isExpired && (
                      <span className={s.badge} style={{ background: "rgba(100,116,139,0.1)", color: "#64748B" }}>
                        <Lock size={10} /> Expired
                      </span>
                    )}

                    {/* Not Started */}
                    {!isInProgress && !isCompleted && !isExpired && a.attempt_status !== "in_progress" && (
                      <span className={s.badge} style={{ background: "rgba(100,116,139,0.06)", color: "var(--text-secondary, #94A3B8)" }}>
                        Not Started
                      </span>
                    )}

                    {/* Open to all */}
                    {a.open_to_all && (
                      <span className={s.badge} style={{ background: "rgba(16,185,129,0.08)", color: "#10B981", border: "1px solid rgba(16,185,129,0.2)" }}>
                        Open to all
                      </span>
                    )}
                  </div>

                  {/* Meta */}
                  <div className={s.metaRow}>
                    {a.start_time && (
                      <span className={s.metaItem}>
                        <Calendar size={13} />
                        {new Date(a.start_time).toLocaleDateString("en-IN", {
                          day: "numeric", month: "short", year: "numeric",
                        })}
                        {" at "}
                        {new Date(a.start_time).toLocaleTimeString("en-IN", {
                          hour: "2-digit", minute: "2-digit",
                        })}
                      </span>
                    )}
                    {a.duration_minutes && (
                      <span className={s.metaItem}>
                        <Clock size={13} /> {a.duration_minutes} min
                      </span>
                    )}
                    {a.total_questions != null && (
                      <span className={s.metaItem}>
                        <FileText size={13} /> {a.total_questions} questions
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  {a.description && (
                    <p className={s.description}>
                      {a.description.length > 120 ? a.description.slice(0, 120) + "…" : a.description}
                    </p>
                  )}
                </div>

                {/* Right action */}
                <div className={s.cardRight}>
                  {isInProgress ? (
                    <button
                      className={s.btnContinue}
                      onClick={() => router.push(`/dashboard/student/assessments/${a.id}`)}
                    >
                      <PlayCircle size={15} /> Continue
                    </button>
                  ) : isStartable ? (
                    <button
                      className={s.btnStart}
                      onClick={() => router.push(`/dashboard/student/assessments/${a.id}`)}
                    >
                      <PlayCircle size={15} /> Start
                    </button>
                  ) : isCompleted ? (
                    <span className={s.statusLabel} style={{ color: "#10B981" }}>
                      <CheckCircle2 size={15} style={{ display: "inline", verticalAlign: "-3px", marginRight: 5 }} />
                      Completed
                    </span>
                  ) : (
                    <span className={s.statusLabel} style={{ color: "var(--text-secondary, #94A3B8)" }}>
                      {isExpired ? "Closed" : "Not open yet"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={s.emptyState}>
          <ClipboardList size={48} className={s.emptyIcon} />
          <p className={s.emptyText}>
            {search
              ? `No assessments match "${search}".`
              : `No ${TABS.find((t) => t.key === activeTab)?.label?.toLowerCase() || ""} assessments found.`}
          </p>
        </div>
      )}
    </div>
  );
}
