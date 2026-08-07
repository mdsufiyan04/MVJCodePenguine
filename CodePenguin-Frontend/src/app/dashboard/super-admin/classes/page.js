"use client";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Users,
  Search,
  AlertCircle,
  Loader2,
  Building2,
  ChevronDown,
  ChevronRight,
  Layers,
  Eye,
  Filter,
} from "lucide-react";
import { getClasses } from "@/lib/api";
import styles from "../superAdmin.module.css";

export default function ClassesPage() {
  const router = useRouter();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [filterDept, setFilterDept] = useState("all");
  const [filterSemester, setFilterSemester] = useState("all");
  const [filterSection, setFilterSection] = useState("all");
  const [expandedDepts, setExpandedDepts] = useState(new Set());

  useEffect(() => {
    async function fetchClasses() {
      try {
        const { ok, data } = await getClasses();
        if (ok) {
          const list = Array.isArray(data) ? data : data.classes || [];
          setClasses(list);
        } else {
          setError(data?.message || "Failed to load classes.");
        }
      } catch (err) {
        setError("Network error. Please try again.");
      } finally {
        setLoading(false);
      }
    }
    fetchClasses();
  }, []);

  // Derive unique filter options
  const departments = useMemo(
    () => [...new Set(classes.map((c) => c.department || c.department_code || "Other"))].sort(),
    [classes]
  );
  const semesters = useMemo(
    () => [...new Set(classes.map((c) => c.semester).filter(Boolean))].sort((a, b) => a - b),
    [classes]
  );
  const sections = useMemo(
    () => [...new Set(classes.map((c) => c.section).filter(Boolean))].sort(),
    [classes]
  );

  // Apply filters + search
  const filtered = useMemo(() => {
    return classes.filter((cls) => {
      const dept = cls.department || cls.department_code || "Other";
      if (filterDept !== "all" && dept !== filterDept) return false;
      if (filterSemester !== "all" && String(cls.semester) !== filterSemester) return false;
      if (filterSection !== "all" && cls.section !== filterSection) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !(cls.class_name || "").toLowerCase().includes(q) &&
          !dept.toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [classes, filterDept, filterSemester, filterSection, search]);

  // Group filtered classes by department
  const groupedByDept = useMemo(() => {
    const map = {};
    filtered.forEach((cls) => {
      const dept = cls.department || cls.department_code || "Other";
      if (!map[dept]) map[dept] = [];
      map[dept].push(cls);
    });
    return map;
  }, [filtered]);

  // Summary metrics
  const totalStudents = classes.reduce((s, c) => s + (c.total_students || 0), 0);
  const totalDepartments = departments.length;
  const totalClasses = classes.length;

  function toggleDept(dept) {
    setExpandedDepts((prev) => {
      const next = new Set(prev);
      if (next.has(dept)) next.delete(dept);
      else next.add(dept);
      return next;
    });
  }

  // ── Loading State ──
  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.pageHeader}>
          <h1 className={styles.pageTitle}>Classes</h1>
          <p className={styles.pageSubtitle}>Loading classes…</p>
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
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Classes</h1>
        <p className={styles.pageSubtitle}>
          Department-wise class structure and student distribution
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className={styles.sectionCard} style={{ borderLeft: "3px solid #F87171" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#F87171" }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* ── Summary Metrics ── */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(139,92,246,0.12)" }}>
            <Building2 size={20} style={{ color: "#8B5CF6" }} />
          </div>
          <span className={styles.statValue}>{totalDepartments}</span>
          <span className={styles.statLabel}>Departments</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(59,130,246,0.12)" }}>
            <GraduationCap size={20} style={{ color: "#3B82F6" }} />
          </div>
          <span className={styles.statValue}>{totalClasses}</span>
          <span className={styles.statLabel}>Total Classes</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon} style={{ background: "rgba(16,185,129,0.12)" }}>
            <Users size={20} style={{ color: "#10B981" }} />
          </div>
          <span className={styles.statValue}>{totalStudents}</span>
          <span className={styles.statLabel}>Total Students</span>
        </div>
      </div>

      {/* ── Filters + Search Bar ── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto auto auto",
          gap: 10,
          marginBottom: 24,
          alignItems: "center",
        }}
      >
        {/* Search */}
        <div style={{ position: "relative" }}>
          <Search
            size={15}
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              color: "#64748B",
              pointerEvents: "none",
            }}
          />
          <input
            type="text"
            placeholder="Search classes or departments…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={inputStyle}
          />
        </div>

        {/* Department filter */}
        <select
          value={filterDept}
          onChange={(e) => setFilterDept(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        {/* Semester filter */}
        <select
          value={filterSemester}
          onChange={(e) => setFilterSemester(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All Semesters</option>
          {semesters.map((s) => (
            <option key={s} value={String(s)}>
              Sem {s}
            </option>
          ))}
        </select>

        {/* Section filter */}
        <select
          value={filterSection}
          onChange={(e) => setFilterSection(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All Sections</option>
          {sections.map((s) => (
            <option key={s} value={s}>
              Sec {s}
            </option>
          ))}
        </select>
      </div>

      {/* ── Department Groups ── */}
      {Object.keys(groupedByDept).length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {Object.entries(groupedByDept)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([dept, deptClasses]) => {
              const isExpanded = expandedDepts.has(dept);
              const deptStudents = deptClasses.reduce((s, c) => s + (c.total_students || 0), 0);
              const deptSemesters = [...new Set(deptClasses.map((c) => c.semester).filter(Boolean))];

              return (
                <div
                  key={dept}
                  style={{
                    background: "var(--bg-card, rgba(255,255,255,0.02))",
                    border: "1px solid var(--border-color, rgba(255,255,255,0.07))",
                    borderRadius: 12,
                    overflow: "hidden",
                  }}
                >
                  {/* Department Header — clickable to expand/collapse */}
                  <button
                    onClick={() => toggleDept(dept)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "16px 20px",
                      background: isExpanded
                        ? "rgba(59,130,246,0.04)"
                        : "transparent",
                      border: "none",
                      cursor: "pointer",
                      fontFamily: "inherit",
                      borderBottom: isExpanded
                        ? "1px solid var(--border-color, rgba(255,255,255,0.06))"
                        : "none",
                      transition: "background 0.15s",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      {isExpanded ? (
                        <ChevronDown size={18} style={{ color: "#3B82F6" }} />
                      ) : (
                        <ChevronRight size={18} style={{ color: "var(--text-tertiary, #64748B)" }} />
                      )}
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 9,
                          background: "rgba(139,92,246,0.12)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Building2 size={17} style={{ color: "#8B5CF6" }} />
                      </div>
                      <div style={{ textAlign: "left" }}>
                        <div
                          style={{
                            fontSize: "0.95rem",
                            fontWeight: 600,
                            color: "var(--text-primary, #E2E8F0)",
                          }}
                        >
                          {dept}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-tertiary, #64748B)", marginTop: 2 }}>
                          {deptClasses.length} class{deptClasses.length !== 1 ? "es" : ""}
                          {deptSemesters.length > 0 &&
                            ` · Semesters: ${deptSemesters.sort((a, b) => a - b).join(", ")}`}
                        </div>
                      </div>
                    </div>

                    {/* Right side stats */}
                    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--text-primary, #E2E8F0)" }}>
                          {deptStudents}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-tertiary, #64748B)" }}>Students</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--text-primary, #E2E8F0)" }}>
                          {deptClasses.length}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-tertiary, #64748B)" }}>Classes</div>
                      </div>
                    </div>
                  </button>

                  {/* Expanded — Class Table */}
                  {isExpanded && (
                    <div style={{ overflowX: "auto" }}>
                      <table style={tableStyle}>
                        <thead>
                          <tr>
                            <th style={{ ...thStyle, width: "25%" }}>Class</th>
                            <th style={{ ...thStyle, width: "15%", textAlign: "center" }}>Semester</th>
                            <th style={{ ...thStyle, width: "15%", textAlign: "center" }}>Section</th>
                            <th style={{ ...thStyle, width: "15%", textAlign: "center" }}>Students</th>
                            <th style={{ ...thStyle, width: "30%", textAlign: "right" }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {deptClasses
                            .sort(
                              (a, b) =>
                                (a.semester || 0) - (b.semester || 0) ||
                                (a.section || "").localeCompare(b.section || "")
                            )
                            .map((cls) => (
                              <tr
                                key={cls.id}
                                style={{ borderBottom: "1px solid var(--border-color, rgba(255,255,255,0.04))" }}
                              >
                                <td style={tdStyle}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <GraduationCap size={15} style={{ color: "#3B82F6", flexShrink: 0 }} />
                                    <span style={{ fontWeight: 600, color: "var(--text-primary, #E2E8F0)" }}>
                                      {cls.class_name || `${cls.semester}${cls.section}`}
                                    </span>
                                  </div>
                                </td>
                                <td style={{ ...tdStyle, textAlign: "center" }}>{cls.semester || "—"}</td>
                                <td style={{ ...tdStyle, textAlign: "center" }}>{cls.section || "—"}</td>
                                <td style={{ ...tdStyle, textAlign: "center" }}>
                                  <span
                                    style={{
                                      background: "rgba(16,185,129,0.1)",
                                      color: "#10B981",
                                      padding: "3px 10px",
                                      borderRadius: 20,
                                      fontSize: "0.82rem",
                                      fontWeight: 600,
                                      display: "inline-block",
                                    }}
                                  >
                                    {cls.total_students ?? "—"}
                                  </span>
                                </td>
                                <td style={{ ...tdStyle, textAlign: "right" }}>
                                  <button
                                    onClick={() =>
                                      router.push(`/dashboard/super-admin/classes/${cls.id}`)
                                    }
                                    style={viewBtnStyle}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.background = "rgba(59,130,246,0.2)";
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.background = "rgba(59,130,246,0.1)";
                                    }}
                                  >
                                    <Eye size={14} />
                                    View Students
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      ) : (
        <div className={styles.sectionCard}>
          <div
            style={{
              textAlign: "center",
              padding: "50px 20px",
              color: "var(--text-tertiary, #64748B)",
            }}
          >
            <GraduationCap size={44} style={{ marginBottom: 14, opacity: 0.4 }} />
            <p style={{ fontSize: "0.95rem", marginBottom: 6 }}>
              {search || filterDept !== "all" || filterSemester !== "all" || filterSection !== "all"
                ? "No classes match your filters."
                : "No classes yet."}
            </p>
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted, #475569)" }}>
              Upload students via CSV to auto-create classes.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared inline styles ──

const inputStyle = {
  width: "100%",
  padding: "9px 12px 9px 34px",
  background: "var(--bg-input, rgba(255,255,255,0.04))",
  border: "1px solid var(--border-color, rgba(255,255,255,0.1))",
  borderRadius: 8,
  color: "var(--text-primary, #E2E8F0)",
  fontSize: "0.85rem",
  outline: "none",
  fontFamily: "inherit",
};

const selectStyle = {
  padding: "9px 12px",
  background: "var(--bg-select, #1E293B)",
  border: "1px solid var(--border-color, rgba(255,255,255,0.1))",
  borderRadius: 8,
  color: "var(--text-primary, #E2E8F0)",
  fontSize: "0.85rem",
  outline: "none",
  fontFamily: "inherit",
  cursor: "pointer",
  width: 150,
};

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  tableLayout: "fixed",
};

const thStyle = {
  padding: "10px 16px",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--text-tertiary, #64748B)",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  textAlign: "left",
  borderBottom: "1px solid var(--border-color, rgba(255,255,255,0.06))",
  background: "var(--bg-card-hover, rgba(255,255,255,0.02))",
};

const tdStyle = {
  padding: "12px 16px",
  fontSize: "0.88rem",
  color: "var(--text-secondary, #CBD5E1)",
};

const viewBtnStyle = {
  background: "rgba(59,130,246,0.1)",
  color: "#3B82F6",
  border: "1px solid rgba(59,130,246,0.2)",
  borderRadius: 6,
  padding: "6px 14px",
  cursor: "pointer",
  fontSize: "0.82rem",
  fontWeight: 500,
  fontFamily: "inherit",
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  transition: "all 0.15s",
};

