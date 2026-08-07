"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useTheme } from "@/context/ThemeProvider";
import {
  ArrowLeft,
  Search,
  AlertCircle,
  Loader2,
  Users,
  GraduationCap,
} from "lucide-react";
import { getClassStudents } from "@/lib/api";
import styles from "../../superAdmin.module.css";

export default function ClassDetailPage() {
  const { classId } = useParams();
  const router = useRouter();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function fetchStudents() {
      try {
        const { ok, data: resData } = await getClassStudents(classId);
        if (ok) {
          setData(resData);
        } else {
          setError(resData?.message || "Failed to load students.");
        }
      } catch (err) {
        setError("Network error. Please try again.");
      } finally {
        setLoading(false);
      }
    }
    if (classId) fetchStudents();
  }, [classId]);

  const students = data?.students || [];
  const classInfo = data?.class || {};

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    return (
      (s.usn || "").toLowerCase().includes(q) ||
      (s.full_name || "").toLowerCase().includes(q) ||
      (s.email || "").toLowerCase().includes(q)
    );
  });

  // ── Theme-aware colors ──
  const textPrimary = isLight ? "#1a202c" : "#E2E8F0";
  const textSecondary = isLight ? "#4a5568" : "#94A3B8";
  const textMuted = isLight ? "#718096" : "#64748B";
  const textSubtle = isLight ? "#2d3748" : "#CBD5E1";
  const borderColor = isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.07)";
  const borderLight = isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.04)";
  const bgCard = isLight ? "#ffffff" : "rgba(255,255,255,0.02)";
  const bgInput = isLight ? "#f7fafc" : "rgba(255,255,255,0.04)";
  const inputBorder = isLight ? "1px solid rgba(0,0,0,0.12)" : "1px solid rgba(255,255,255,0.1)";
  const thBg = isLight ? "#f7fafc" : "rgba(255,255,255,0.02)";
  const thBorder = isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.06)";

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.pageHeader}>
          <h1 className={styles.pageTitle}>Class Details</h1>
          <p className={styles.pageSubtitle}>Loading students…</p>
        </div>
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
          <Loader2 size={36} className={styles.spinner} style={{ color: "#3B82F6" }} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* Back + Header */}
      <div style={{ marginBottom: 8 }}>
        <button
          onClick={() => router.push("/dashboard/super-admin/classes")}
          style={{
            background: "none",
            border: "none",
            color: "#3B82F6",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: "0.88rem",
            fontFamily: "inherit",
            padding: 0,
            marginBottom: 12,
          }}
        >
          <ArrowLeft size={16} /> Back to Classes
        </button>
      </div>

      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>
          <GraduationCap size={24} style={{ verticalAlign: "middle", marginRight: 8 }} />
          {classInfo.class_name || "Class"}{" "}
          {classInfo.department ? `— ${classInfo.department}` : ""}
        </h1>
        <p className={styles.pageSubtitle}>
          {classInfo.semester && `Semester ${classInfo.semester}`}
          {classInfo.section && ` · Section ${classInfo.section}`}
          {classInfo.total_students != null && ` · ${classInfo.total_students} students`}
        </p>
      </div>

      {error && (
        <div className={styles.sectionCard} style={{ borderLeft: "3px solid #F87171" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#F87171" }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Search */}
      {students.length > 0 && (
        <div style={{ marginBottom: 20, position: "relative", maxWidth: 400 }}>
          <Search
            size={16}
            style={{
              position: "absolute",
              left: 12,
              top: "50%",
              transform: "translateY(-50%)",
              color: textMuted,
            }}
          />
          <input
            type="text"
            placeholder="Search by USN, name, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 12px 10px 36px",
              background: bgInput,
              border: inputBorder,
              borderRadius: 8,
              color: textPrimary,
              fontSize: "0.9rem",
              outline: "none",
              fontFamily: "inherit",
            }}
          />
        </div>
      )}

      {/* Stats Bar */}
      <div className={styles.statsGrid} style={{ marginBottom: 20 }}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59,130,246,0.12)" }}>
            <Users size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>{students.length}</span>
          <span className={styles.statLabel}>Total Students</span>
        </div>
      </div>

      {/* Students Table */}
      {filtered.length > 0 ? (
        <div
          style={{
            background: bgCard,
            border: `1px solid ${borderColor}`,
            borderRadius: 12,
            overflow: "hidden",
          }}
        >
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <thead>
                <tr>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "4%" }}>#</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "14%" }}>USN</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "18%" }}>Full Name</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "22%" }}>Email</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "14%" }}>Phone</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "12%" }}>Department</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "8%", textAlign: "center" }}>Semester</th>
                  <th style={{ ...getThStyle(isLight, thBg, thBorder), width: "8%", textAlign: "center" }}>Section</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s, i) => (
                  <tr key={s.id || s.usn || i} style={{ borderBottom: `1px solid ${borderLight}` }}>
                    <td style={{ ...getTdStyle(textMuted) }}>{i + 1}</td>
                    <td style={{ ...getTdStyle(textPrimary), fontWeight: 600 }}>{s.usn || "—"}</td>
                    <td style={{ ...getTdStyle(textPrimary) }}>{s.full_name || "—"}</td>
                    <td style={{ ...getTdStyle(textSecondary), fontSize: "0.82rem" }}>{s.email || "—"}</td>
                    <td style={{ ...getTdStyle(textSecondary) }}>{s.phone_number || "—"}</td>
                    <td style={{ ...getTdStyle(textSubtle) }}>
                      <span
                        style={{
                          background: "rgba(139,92,246,0.1)",
                          color: "#A78BFA",
                          padding: "3px 10px",
                          borderRadius: 20,
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          display: "inline-block",
                        }}
                      >
                        {s.department || s.department_code || "—"}
                      </span>
                    </td>
                    <td style={{ ...getTdStyle(textSubtle), textAlign: "center" }}>{s.semester || "—"}</td>
                    <td style={{ ...getTdStyle(textSubtle), textAlign: "center" }}>{s.section || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div
          style={{
            background: bgCard,
            border: `1px solid ${borderColor}`,
            borderRadius: 12,
            padding: "40px 20px",
            textAlign: "center",
            color: textMuted,
          }}
        >
          <Users size={40} style={{ marginBottom: 12, opacity: 0.5 }} />
          <p style={{ fontSize: "0.95rem" }}>
            {search ? "No students match your search." : "No students found in this class."}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Theme-aware style helpers ──

function getThStyle(isLight, bg, borderColor) {
  return {
    padding: "10px 16px",
    fontSize: "0.78rem",
    fontWeight: 600,
    color: isLight ? "#4a5568" : "#64748B",
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    textAlign: "left",
    borderBottom: `1px solid ${borderColor}`,
    background: bg,
  };
}

function getTdStyle(color) {
  return {
    padding: "12px 16px",
    fontSize: "0.88rem",
    color,
  };
}


