"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import {
    ArrowLeft, Loader2, AlertCircle, CheckCircle2, X, Calendar, Clock, Users,
    ClipboardList, Eye, FileEdit, Send, Archive, Trash2, Plus, Search,
    GripVertical, ChevronDown, ChevronUp, UserPlus, BookOpen, Mail,
} from "lucide-react";
import {
    getAssessmentById, updateAssessment, deleteAssessment, publishAssessment, archiveAssessment,
    addAssessmentSection, updateAssessmentSection, deleteAssessmentSection,
    addSectionQuestions, removeSectionQuestion,
    addAssessmentInvitees, getAssessmentInvitees, removeAssessmentInvitee,
    assignAssessmentClasses, getAssessmentClasses, unassignAssessmentClass,
    getClasses, getOrgClassStudents, getQuestions,
} from "@/lib/api";
import styles from "../../superAdmin.module.css";

const TABS = ["Overview", "Sections & Questions", "Invitees", "Classes"];

const STATUS_CONFIG = {
    draft: { label: "Draft", color: "#F59E0B", bg: "rgba(245,158,11,0.1)" },
    scheduled: { label: "Scheduled", color: "#3B82F6", bg: "rgba(59,130,246,0.1)" },
    active: { label: "Active", color: "#10B981", bg: "rgba(16,185,129,0.1)" },
    completed: { label: "Completed", color: "#8B5CF6", bg: "rgba(139,92,246,0.1)" },
    closed: { label: "Closed", color: "var(--assess-text-faint)", bg: "rgba(100,116,139,0.1)" },
    archived: { label: "Archived", color: "var(--assess-text-faint)", bg: "rgba(100,116,139,0.1)" },
};

export default function SuperAdminAssessmentDetailPage() {
    return <AssessmentDetailPage role="super_admin" basePath="/dashboard/super-admin/assessments" />;
}

export function AssessmentDetailPage({ role, basePath }) {
    const router = useRouter();
    const params = useParams();
    const id = params.id;

    const [assessment, setAssessment] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [activeTab, setActiveTab] = useState(0);
    const [actionLoading, setActionLoading] = useState(false);

    const canDelete = role === "super_admin";

    const fetchAssessment = useCallback(async () => {
        try {
            const { ok, data } = await getAssessmentById(id);
            if (ok) {
                setAssessment(data.assessment || data);
            } else {
                setError(data?.message || "Failed to load assessment.");
            }
        } catch {
            setError("Network error.");
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { fetchAssessment(); }, [fetchAssessment]);

    // Clear success after 3s
    useEffect(() => { if (success) { const t = setTimeout(() => setSuccess(null), 3000); return () => clearTimeout(t); } }, [success]);

    async function handlePublish() {
        setActionLoading(true);
        try {
            const { ok, data } = await publishAssessment(id);
            if (ok) { setSuccess("Assessment published!"); fetchAssessment(); }
            else setError(data?.message || "Publish failed");
        } finally { setActionLoading(false); }
    }

    async function handleArchive() {
        setActionLoading(true);
        try {
            const { ok, data } = await archiveAssessment(id);
            if (ok) { setSuccess("Assessment archived!"); fetchAssessment(); }
            else setError(data?.message || "Archive failed");
        } finally { setActionLoading(false); }
    }

    async function handleDelete() {
        if (!confirm("Are you sure you want to delete this assessment? This cannot be undone.")) return;
        setActionLoading(true);
        try {
            const { ok, data } = await deleteAssessment(id);
            if (ok) { router.push(basePath); }
            else setError(data?.message || "Delete failed");
        } finally { setActionLoading(false); }
    }

    if (loading) {
        return (
            <div className={styles.page}>
                <div className={styles.pageHeader}><h1 className={styles.pageTitle}>Assessment Details</h1></div>
                <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
                    <Loader2 size={36} className={styles.spinner} style={{ color: "#3B82F6" }} />
                </div>
            </div>
        );
    }

    if (!assessment) {
        return (
            <div className={styles.page}>
                <button onClick={() => router.push(basePath)} style={backBtnStyle}><ArrowLeft size={16} /> Back</button>
                <div style={{ ...cardStyle, textAlign: "center", padding: 48, marginTop: 16 }}>
                    <AlertCircle size={48} style={{ color: "#F87171", marginBottom: 12 }} />
                    <p style={{ color: "#F87171" }}>{error || "Assessment not found."}</p>
                </div>
            </div>
        );
    }

    const sc = STATUS_CONFIG[assessment.status] || STATUS_CONFIG.draft;

    return (
        <div className={styles.page}>
            {/* Header */}
            <div style={{ marginBottom: 20 }}>
                <button onClick={() => router.push(basePath)} style={backBtnStyle}><ArrowLeft size={16} /> Back to Assessments</button>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 12 }}>
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
                            <h1 style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--assess-text)", margin: 0 }}>{assessment.title}</h1>
                            <span style={{ padding: "4px 12px", borderRadius: 20, fontSize: "0.75rem", fontWeight: 600, background: sc.bg, color: sc.color }}>{sc.label}</span>
                        </div>
                        {assessment.description && <p style={{ color: "var(--assess-text-muted)", fontSize: "0.85rem", margin: 0 }}>{assessment.description}</p>}
                    </div>
                    <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                        {assessment.status === "draft" && (
                            <button onClick={handlePublish} disabled={actionLoading} style={{ ...actionBtnGreen }} title="Publish"><Send size={15} /> Publish</button>
                        )}
                        {["draft", "active", "completed"].includes(assessment.status) && (
                            <button onClick={handleArchive} disabled={actionLoading} style={actionBtnGray} title="Archive"><Archive size={15} /> Archive</button>
                        )}
                        {canDelete && (
                            <button onClick={handleDelete} disabled={actionLoading} style={actionBtnRed} title="Delete"><Trash2 size={15} /> Delete</button>
                        )}
                    </div>
                </div>
            </div>

            {/* Alerts */}
            {error && <div style={{ ...alertStyle, borderLeftColor: "#F87171", marginBottom: 16 }}><AlertCircle size={16} style={{ color: "#F87171" }} /><span style={{ color: "#F87171", flex: 1 }}>{error}</span><button onClick={() => setError(null)} style={closeBtnStyle}><X size={14} /></button></div>}
            {success && <div style={{ ...alertStyle, borderLeftColor: "#10B981", marginBottom: 16 }}><CheckCircle2 size={16} style={{ color: "#10B981" }} /><span style={{ color: "#10B981" }}>{success}</span></div>}

            {/* Tabs */}
            <div style={{ ...cardStyle, display: "flex", gap: 4, padding: "8px 12px", marginBottom: 20 }}>
                {TABS.map((t, i) => (
                    <button key={t} onClick={() => setActiveTab(i)} style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "0.82rem", fontWeight: 500, background: activeTab === i ? "#3B82F6" : "transparent", color: activeTab === i ? "#fff" : "#94A3B8", transition: "all 0.15s" }}>
                        {t}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            {activeTab === 0 && <OverviewTab assessment={assessment} onUpdate={fetchAssessment} setError={setError} setSuccess={setSuccess} />}
            {activeTab === 1 && <SectionsTab assessmentId={id} assessment={assessment} onUpdate={fetchAssessment} setError={setError} setSuccess={setSuccess} />}
            {activeTab === 2 && <InviteesTab assessmentId={id} setError={setError} setSuccess={setSuccess} />}
            {activeTab === 3 && <ClassesTab assessmentId={id} setError={setError} setSuccess={setSuccess} />}
        </div>
    );
}

// ════════════════════════════════════════
//  TAB: Overview
// ════════════════════════════════════════
function OverviewTab({ assessment, onUpdate, setError, setSuccess }) {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({});

    function startEdit() {
        setForm({
            title: assessment.title || "",
            description: assessment.description || "",
            start_time: assessment.start_time ? assessment.start_time.slice(0, 16) : "",
            end_time: assessment.end_time ? assessment.end_time.slice(0, 16) : "",
            duration_minutes: assessment.duration_minutes || assessment.time_limit || 60,
            shuffle_questions: assessment.shuffle_questions ?? false,
            shuffle_options: assessment.shuffle_options ?? false,
        });
        setEditing(true);
    }

    async function saveEdit() {
        setSaving(true);
        try {
            const payload = {
                title: form.title,
                description: form.description,
                startDate: form.start_time ? new Date(form.start_time).toISOString() : undefined,
                endDate: form.end_time ? new Date(form.end_time).toISOString() : undefined,
                timeLimit: Number(form.duration_minutes),
                shuffleQuestions: form.shuffle_questions,
                shuffleOptions: form.shuffle_options,
            };
            const { ok, data } = await updateAssessment(assessment.id, payload);
            if (ok) { setSuccess("Updated!"); setEditing(false); onUpdate(); }
            else setError(data?.message || "Update failed");
        } finally { setSaving(false); }
    }

    const a = assessment;
    const startTime = a.start_time || a.startTime;
    const endTime = a.end_time || a.endTime;
    const duration = a.duration_minutes || a.time_limit || a.durationMinutes;

    if (editing) {
        return (
            <div style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h3 style={{ color: "var(--assess-text)", fontSize: "1rem", fontWeight: 600, margin: 0 }}>Edit Assessment</h3>
                    <button onClick={() => setEditing(false)} style={closeBtnStyle}><X size={18} /></button>
                </div>
                <div style={{ display: "grid", gap: 14 }}>
                    <div><label style={labelStyle}>Title</label><input type="text" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} style={fieldStyle} /></div>
                    <div><label style={labelStyle}>Description</label><textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} style={{ ...fieldStyle, resize: "vertical" }} /></div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                        <div><label style={labelStyle}>Start</label><input type="datetime-local" value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} style={fieldStyle} /></div>
                        <div><label style={labelStyle}>End</label><input type="datetime-local" value={form.end_time} onChange={e => setForm({ ...form, end_time: e.target.value })} style={fieldStyle} /></div>
                        <div><label style={labelStyle}>Duration (min)</label><input type="number" min={1} value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: e.target.value })} style={fieldStyle} /></div>
                    </div>
                    <div style={{ display: "flex", gap: 16 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><input type="checkbox" checked={form.shuffle_questions} onChange={e => setForm({ ...form, shuffle_questions: e.target.checked })} style={{ accentColor: "#3B82F6" }} /><span style={{ fontSize: "0.85rem", color: "var(--assess-text)" }}>Shuffle Questions</span></label>
                        <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><input type="checkbox" checked={form.shuffle_options} onChange={e => setForm({ ...form, shuffle_options: e.target.checked })} style={{ accentColor: "#3B82F6" }} /><span style={{ fontSize: "0.85rem", color: "var(--assess-text)" }}>Shuffle Options</span></label>
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                        <button onClick={() => setEditing(false)} style={navBtnStyle}>Cancel</button>
                        <button onClick={saveEdit} disabled={saving} style={primaryBtnStyle}>{saving ? "Saving…" : "Save Changes"}</button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div style={{ display: "grid", gap: 16 }}>
            <div style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h3 style={sectionHeading}>Details</h3>
                    {assessment.status === "draft" && <button onClick={startEdit} style={addBtnStyle}><FileEdit size={14} /> Edit</button>}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
                    <div><span style={metaLabel}><Calendar size={13} /> Start</span><p style={metaValue}>{startTime ? new Date(startTime).toLocaleString() : "—"}</p></div>
                    <div><span style={metaLabel}><Calendar size={13} /> End</span><p style={metaValue}>{endTime ? new Date(endTime).toLocaleString() : "—"}</p></div>
                    <div><span style={metaLabel}><Clock size={13} /> Duration</span><p style={metaValue}>{duration ? `${duration} min` : "—"}</p></div>
                </div>
            </div>

            {/* Settings row */}
            <div style={cardStyle}>
                <h3 style={{ ...sectionHeading, marginBottom: 12 }}>Settings</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {a.shuffle_questions && <span style={pillStyle}>Shuffle Questions</span>}
                    {a.shuffle_options && <span style={pillStyle}>Shuffle Options</span>}
                    {a.enable_screen_recording && <span style={pillStyle}>Screen Recording</span>}
                    {a.enable_video_recording && <span style={pillStyle}>Video Recording</span>}
                    {a.enable_audio_recording && <span style={pillStyle}>Audio Recording</span>}
                    {a.negative_marking_enabled && <span style={pillStyle}>Negative Marking</span>}
                    {a.is_open_to_all && <span style={pillStyle}>Open to All</span>}
                    {!a.shuffle_questions && !a.shuffle_options && !a.enable_screen_recording && !a.enable_video_recording && !a.enable_audio_recording && !a.negative_marking_enabled && !a.is_open_to_all && <span style={{ color: "var(--assess-text-faint)", fontSize: "0.85rem" }}>Default settings</span>}
                </div>
            </div>

            {/* Stats row */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div style={statCardStyle}><ClipboardList size={18} style={{ color: "#3B82F6" }} /><span style={statNum}>{a.question_count ?? a.total_questions ?? "—"}</span><span style={statLbl}>Questions</span></div>
                <div style={statCardStyle}><Users size={18} style={{ color: "#8B5CF6" }} /><span style={statNum}>{a.invitee_count ?? a.total_invitees ?? "—"}</span><span style={statLbl}>Invitees</span></div>
                <div style={statCardStyle}><BookOpen size={18} style={{ color: "#10B981" }} /><span style={statNum}>{a.subject_name || a.subjectName || "—"}</span><span style={statLbl}>Subject</span></div>
            </div>
        </div>
    );
}

// ════════════════════════════════════════
//  TAB: Sections & Questions
// ════════════════════════════════════════
function SectionsTab({ assessmentId, assessment, onUpdate, setError, setSuccess }) {
    const sections = assessment.sections || [];
    const [newTitle, setNewTitle] = useState("");
    const [adding, setAdding] = useState(false);
    const [expandedSection, setExpandedSection] = useState(null);

    // Question bank picker state
    const [pickingForSection, setPickingForSection] = useState(null);
    const [bankQuestions, setBankQuestions] = useState([]);
    const [bankLoading, setBankLoading] = useState(false);
    const [bankSearch, setBankSearch] = useState("");
    const [bankPage, setBankPage] = useState(1);
    const [bankTotal, setBankTotal] = useState(1);

    async function handleAddSection() {
        if (!newTitle.trim()) return;
        setAdding(true);
        try {
            const { ok, data } = await addAssessmentSection(assessmentId, { title: newTitle, description: "", displayOrder: sections.length });
            if (ok) { setSuccess("Section added!"); setNewTitle(""); onUpdate(); }
            else setError(data?.message || "Failed to add section");
        } finally { setAdding(false); }
    }

    async function handleDeleteSection(sectionId) {
        if (!confirm("Delete this section and all its questions?")) return;
        const { ok, data } = await deleteAssessmentSection(assessmentId, sectionId);
        if (ok) { setSuccess("Section deleted"); onUpdate(); }
        else setError(data?.message || "Failed to delete section");
    }

    async function handleRemoveQuestion(sectionId, questionId) {
        const { ok, data } = await removeSectionQuestion(assessmentId, sectionId, questionId);
        if (ok) { setSuccess("Question removed"); onUpdate(); }
        else setError(data?.message || "Failed to remove question");
    }

    // Question bank
    const fetchBank = useCallback(async () => {
        setBankLoading(true);
        try {
            const { ok, data } = await getQuestions({ type: "mcq", search: bankSearch || undefined, page: bankPage, limit: 15 });
            if (ok) { setBankQuestions(data.questions || data.data || []); setBankTotal(data.totalPages || data.pagination?.totalPages || 1); }
        } catch { /* ignore */ }
        finally { setBankLoading(false); }
    }, [bankSearch, bankPage]);

    useEffect(() => { if (pickingForSection) fetchBank(); }, [pickingForSection, fetchBank]);

    async function handleAddQuestionsFromBank(sectionId, questions) {
        const payload = questions.map(q => ({ questionId: q.id || q._id, marks: q.marks || 1 }));
        const { ok, data } = await addSectionQuestions(assessmentId, sectionId, payload);
        if (ok) { setSuccess(`${payload.length} question(s) added!`); setPickingForSection(null); onUpdate(); }
        else setError(data?.message || "Failed to add questions");
    }

    return (
        <div style={{ display: "grid", gap: 16 }}>
            {/* Add section */}
            <div style={{ ...cardStyle, display: "flex", gap: 8, alignItems: "center" }}>
                <input type="text" value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="New section title…" style={{ ...fieldStyle, flex: 1 }} onKeyDown={e => e.key === "Enter" && handleAddSection()} />
                <button onClick={handleAddSection} disabled={adding || !newTitle.trim()} style={addBtnStyle}><Plus size={14} /> {adding ? "Adding…" : "Add Section"}</button>
            </div>

            {/* Sections list */}
            {sections.length === 0 ? (
                <div style={{ ...cardStyle, textAlign: "center", padding: 40, color: "var(--assess-text-faint)" }}>No sections yet. Add one above.</div>
            ) : (
                sections.map(sec => {
                    const secId = sec.id || sec._id;
                    const isExpanded = expandedSection === secId;
                    const questions = sec.questions || [];
                    return (
                        <div key={secId} style={cardStyle}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }} onClick={() => setExpandedSection(isExpanded ? null : secId)}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <GripVertical size={16} style={{ color: "var(--assess-text-faint)" }} />
                                    <h4 style={{ color: "var(--assess-text)", fontSize: "0.95rem", fontWeight: 600, margin: 0 }}>{sec.title}</h4>
                                    <span style={badgeStyle}>{questions.length} Q</span>
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <button onClick={e => { e.stopPropagation(); setPickingForSection(secId); setBankPage(1); setBankSearch(""); }} style={{ ...addBtnStyle, padding: "5px 10px" }}><Plus size={12} /> Add Q</button>
                                    <button onClick={e => { e.stopPropagation(); handleDeleteSection(secId); }} style={{ ...iconActionStyle, color: "#F87171" }}><Trash2 size={15} /></button>
                                    {isExpanded ? <ChevronUp size={16} style={{ color: "var(--assess-text-muted)" }} /> : <ChevronDown size={16} style={{ color: "var(--assess-text-muted)" }} />}
                                </div>
                            </div>
                            {sec.description && <p style={{ color: "var(--assess-text-faint)", fontSize: "0.82rem", margin: "8px 0 0 24px" }}>{sec.description}</p>}

                            {isExpanded && (
                                <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--assess-border-light)" }}>
                                    {questions.length === 0 ? (
                                        <p style={{ color: "var(--assess-text-faint)", fontSize: "0.85rem", textAlign: "center", padding: 16 }}>No questions in this section.</p>
                                    ) : (
                                        <div style={{ display: "grid", gap: 6 }}>
                                            {questions.map((q, qi) => (
                                                <div key={q.id || q.question_id || qi} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", background: "rgba(59,130,246,0.04)", border: "1px solid rgba(59,130,246,0.1)", borderRadius: 8 }}>
                                                    <span style={{ width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 4, fontSize: "0.7rem", fontWeight: 700, background: "rgba(59,130,246,0.15)", color: "#3B82F6" }}>{qi + 1}</span>
                                                    <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.82rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{q.title || q.question_text || `Question ${qi + 1}`}</span>
                                                    {q.marks != null && <span style={{ ...badgeStyle, background: "rgba(59,130,246,0.1)", color: "#3B82F6" }}>{q.marks} marks</span>}
                                                    {q.difficulty && <span style={{ ...badgeStyle, background: q.difficulty === "easy" ? "rgba(16,185,129,0.1)" : q.difficulty === "hard" ? "rgba(239,68,68,0.1)" : "rgba(245,158,11,0.1)", color: q.difficulty === "easy" ? "#10B981" : q.difficulty === "hard" ? "#EF4444" : "#F59E0B" }}>{q.difficulty}</span>}
                                                    <button onClick={() => handleRemoveQuestion(secId, q.id || q.question_id)} style={{ ...iconActionStyle, color: "#F87171" }}><Trash2 size={14} /></button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })
            )}

            {/* Question Bank Picker Modal */}
            {pickingForSection && (
                <QuestionBankModal
                    onClose={() => setPickingForSection(null)}
                    onAdd={(selectedQuestions) => handleAddQuestionsFromBank(pickingForSection, selectedQuestions)}
                    bankQuestions={bankQuestions}
                    bankLoading={bankLoading}
                    bankSearch={bankSearch}
                    setBankSearch={s => { setBankSearch(s); setBankPage(1); }}
                    bankPage={bankPage}
                    setBankPage={setBankPage}
                    bankTotal={bankTotal}
                    fetchBank={fetchBank}
                />
            )}
        </div>
    );
}

// ════════════════════════════════════════
//  Question Bank Modal (reusable)
// ════════════════════════════════════════
function QuestionBankModal({ onClose, onAdd, bankQuestions, bankLoading, bankSearch, setBankSearch, bankPage, setBankPage, bankTotal, fetchBank }) {
    const [selected, setSelected] = useState([]);

    function toggleSelect(q) {
        const qId = q.id || q._id;
        setSelected(prev => prev.some(s => (s.id || s._id) === qId) ? prev.filter(s => (s.id || s._id) !== qId) : [...prev, q]);
    }

    return (
        <div style={overlayStyle} onClick={onClose}>
            <div style={{ ...modalStyle, maxWidth: 700 }} onClick={e => e.stopPropagation()}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--assess-border)", paddingBottom: 16, marginBottom: 16 }}>
                    <h2 style={{ fontSize: "1.1rem", fontWeight: 600, color: "var(--assess-text)", margin: 0 }}>Add Questions from Bank</h2>
                    <button onClick={onClose} style={closeBtnStyle}><X size={20} /></button>
                </div>

                <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                    <div style={{ position: "relative", flex: 1 }}>
                        <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--assess-text-faint)" }} />
                        <input type="text" value={bankSearch} onChange={e => setBankSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && fetchBank()} placeholder="Search questions…" style={{ ...fieldStyle, paddingLeft: 32 }} />
                    </div>
                    <button onClick={fetchBank} style={addBtnStyle}><Search size={14} /></button>
                </div>

                <div style={{ maxHeight: 360, overflowY: "auto", border: "1px solid var(--assess-border-light)", borderRadius: 10 }}>
                    {bankLoading ? (
                        <div style={{ textAlign: "center", padding: 32 }}><Loader2 size={20} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>
                    ) : bankQuestions.length === 0 ? (
                        <div style={{ textAlign: "center", padding: 32, color: "var(--assess-text-muted)" }}>No questions found.</div>
                    ) : (
                        bankQuestions.map(q => {
                            const qId = q.id || q._id;
                            const isSelected = selected.some(s => (s.id || s._id) === qId);
                            return (
                                <div key={qId} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: "1px solid var(--assess-border-light)", background: isSelected ? "rgba(16,185,129,0.06)" : "transparent", cursor: "pointer" }} onClick={() => toggleSelect(q)}>
                                    <input type="checkbox" checked={isSelected} readOnly style={{ accentColor: "#3B82F6", width: 16, height: 16 }} />
                                    <div style={{ flex: 1 }}>
                                        <span style={{ color: "var(--assess-text)", fontSize: "0.85rem", fontWeight: 500 }}>{q.title}</span>
                                        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                                            {q.difficulty && <span style={{ ...badgeStyle, background: q.difficulty === "easy" ? "rgba(16,185,129,0.1)" : q.difficulty === "hard" ? "rgba(239,68,68,0.1)" : "rgba(245,158,11,0.1)", color: q.difficulty === "easy" ? "#10B981" : q.difficulty === "hard" ? "#EF4444" : "#F59E0B" }}>{q.difficulty}</span>}
                                            <span style={{ ...badgeStyle, background: "rgba(59,130,246,0.1)", color: "#3B82F6" }}>{q.marks || 1} marks</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {bankTotal > 1 && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "12px 0 0" }}>
                        <button disabled={bankPage <= 1} onClick={() => setBankPage(p => p - 1)} style={{ ...paginationBtnStyle, opacity: bankPage <= 1 ? 0.4 : 1 }}>Prev</button>
                        <span style={{ fontSize: "0.82rem", color: "var(--assess-text-muted)" }}>Page {bankPage} / {bankTotal}</span>
                        <button disabled={bankPage >= bankTotal} onClick={() => setBankPage(p => p + 1)} style={{ ...paginationBtnStyle, opacity: bankPage >= bankTotal ? 0.4 : 1 }}>Next</button>
                    </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--assess-border-light)" }}>
                    <span style={{ fontSize: "0.82rem", color: "var(--assess-text-muted)" }}>{selected.length} selected</span>
                    <button onClick={() => onAdd(selected)} disabled={selected.length === 0} style={{ ...primaryBtnStyle, opacity: selected.length === 0 ? 0.5 : 1 }}>Add {selected.length} Question{selected.length !== 1 ? "s" : ""}</button>
                </div>
            </div>
        </div>
    );
}

// ════════════════════════════════════════
//  TAB: Invitees
// ════════════════════════════════════════
function InviteesTab({ assessmentId, setError, setSuccess }) {
    const [invitees, setInvitees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [emailInput, setEmailInput] = useState("");
    const [inviting, setInviting] = useState(false);

    // Class-based student picker
    const [classes, setClasses] = useState([]);
    const [selectedClass, setSelectedClass] = useState(null);
    const [classStudents, setClassStudents] = useState([]);
    const [selectedStudents, setSelectedStudents] = useState([]);
    const [loadingStudents, setLoadingStudents] = useState(false);
    const [showPicker, setShowPicker] = useState(false);

    const fetchInvitees = useCallback(async () => {
        try {
            const { ok, data } = await getAssessmentInvitees(assessmentId);
            if (ok) setInvitees(data.invitees || data || []);
        } catch { /* ignore */ }
        finally { setLoading(false); }
    }, [assessmentId]);

    useEffect(() => { fetchInvitees(); }, [fetchInvitees]);

    // Load classes for picker
    useEffect(() => {
        if (showPicker && classes.length === 0) {
            getClasses().then(({ ok, data }) => {
                if (ok) setClasses(data?.classes || data?.data || (Array.isArray(data) ? data : []));
            });
        }
    }, [showPicker, classes.length]);

    // Load students when class selected
    useEffect(() => {
        if (!selectedClass) { setClassStudents([]); return; }
        setLoadingStudents(true);
        getOrgClassStudents(selectedClass).then(({ ok, data }) => {
            if (ok) setClassStudents(data.students || data || []);
        }).finally(() => setLoadingStudents(false));
    }, [selectedClass]);

    async function handleInviteByEmail() {
        const emails = emailInput.split(/[,\n]+/).map(e => e.trim()).filter(Boolean);
        if (emails.length === 0) return;
        setInviting(true);
        try {
            const inviteeList = emails.map(email => ({ email }));
            const { ok, data } = await addAssessmentInvitees(assessmentId, inviteeList);
            if (ok) { setSuccess(`${emails.length} invitee(s) added!`); setEmailInput(""); fetchInvitees(); }
            else setError(data?.message || "Invite failed");
        } finally { setInviting(false); }
    }

    async function handleInviteStudents() {
        if (selectedStudents.length === 0) return;
        setInviting(true);
        try {
            const inviteeList = selectedStudents.map(userId => ({ userId }));
            const { ok, data } = await addAssessmentInvitees(assessmentId, inviteeList);
            if (ok) { setSuccess(`${selectedStudents.length} student(s) invited!`); setSelectedStudents([]); setShowPicker(false); fetchInvitees(); }
            else setError(data?.message || "Invite failed");
        } finally { setInviting(false); }
    }

    async function handleRemove(inviteeId) {
        const { ok, data } = await removeAssessmentInvitee(assessmentId, inviteeId);
        if (ok) { setSuccess("Invitee removed"); fetchInvitees(); }
        else setError(data?.message || "Failed to remove");
    }

    function toggleStudent(studentId) {
        setSelectedStudents(prev => prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]);
    }

    return (
        <div style={{ display: "grid", gap: 16 }}>
            {/* Invite by email */}
            <div style={cardStyle}>
                <h3 style={{ ...sectionHeading, marginBottom: 12 }}><Mail size={16} /> Invite by Email</h3>
                <div style={{ display: "flex", gap: 8 }}>
                    <input type="text" value={emailInput} onChange={e => setEmailInput(e.target.value)} placeholder="email@example.com (comma-separated)" style={{ ...fieldStyle, flex: 1 }} onKeyDown={e => e.key === "Enter" && handleInviteByEmail()} />
                    <button onClick={handleInviteByEmail} disabled={inviting || !emailInput.trim()} style={addBtnStyle}><UserPlus size={14} /> {inviting ? "Inviting…" : "Invite"}</button>
                </div>
            </div>

            {/* Invite from class */}
            <div style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <h3 style={{ ...sectionHeading, margin: 0 }}><Users size={16} /> Invite from Class</h3>
                    <button onClick={() => setShowPicker(!showPicker)} style={addBtnStyle}>{showPicker ? "Close" : "Open Picker"}</button>
                </div>

                {showPicker && (
                    <div style={{ borderTop: "1px solid var(--assess-border-light)", paddingTop: 12 }}>
                        <select value={selectedClass || ""} onChange={e => { setSelectedClass(e.target.value || null); setSelectedStudents([]); }} style={{ ...fieldStyle, marginBottom: 12, cursor: "pointer" }}>
                            <option value="">Select a class…</option>
                            {classes.map(c => <option key={c.id || c._id} value={c.id || c._id}>{c.class_name || c.name}{c.section ? ` — ${c.section}` : ""}</option>)}
                        </select>

                        {loadingStudents ? (
                            <div style={{ textAlign: "center", padding: 20 }}><Loader2 size={20} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>
                        ) : classStudents.length > 0 ? (
                            <>
                                <div style={{ maxHeight: 250, overflowY: "auto", border: "1px solid var(--assess-border-light)", borderRadius: 10, marginBottom: 12 }}>
                                    {classStudents.map(s => {
                                        const sid = s.id || s.user_id || s._id;
                                        const isSelected = selectedStudents.includes(sid);
                                        return (
                                            <label key={sid} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: "1px solid var(--assess-border-light)", cursor: "pointer", background: isSelected ? "rgba(59,130,246,0.06)" : "transparent" }}>
                                                <input type="checkbox" checked={isSelected} onChange={() => toggleStudent(sid)} style={{ accentColor: "#3B82F6", width: 16, height: 16 }} />
                                                <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.85rem" }}>{s.full_name || s.name || s.email}</span>
                                                {s.usn && <span style={badgeStyle}>{s.usn}</span>}
                                                <span style={{ color: "var(--assess-text-faint)", fontSize: "0.78rem" }}>{s.email}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <span style={{ fontSize: "0.82rem", color: "var(--assess-text-muted)" }}>{selectedStudents.length} selected</span>
                                    <button onClick={handleInviteStudents} disabled={inviting || selectedStudents.length === 0} style={{ ...primaryBtnStyle, opacity: selectedStudents.length === 0 ? 0.5 : 1 }}><UserPlus size={14} /> Invite {selectedStudents.length} Student{selectedStudents.length !== 1 ? "s" : ""}</button>
                                </div>
                            </>
                        ) : selectedClass ? (
                            <p style={{ color: "var(--assess-text-faint)", fontSize: "0.85rem", textAlign: "center", padding: 16 }}>No students in this class.</p>
                        ) : null}
                    </div>
                )}
            </div>

            {/* Current invitees list */}
            <div style={cardStyle}>
                <h3 style={{ ...sectionHeading, marginBottom: 12 }}>Current Invitees ({invitees.length})</h3>
                {loading ? (
                    <div style={{ textAlign: "center", padding: 20 }}><Loader2 size={20} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>
                ) : invitees.length === 0 ? (
                    <p style={{ color: "var(--assess-text-faint)", fontSize: "0.85rem", textAlign: "center", padding: 16 }}>No invitees yet.</p>
                ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                        {invitees.map((inv, i) => {
                            const invId = inv.id || inv.invitee_id || inv._id || i;
                            return (
                                <div key={invId} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: "var(--assess-card-bg)", border: "1px solid var(--assess-border-light)", borderRadius: 8 }}>
                                    <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(59,130,246,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", fontWeight: 700, color: "#3B82F6" }}>{(inv.full_name || inv.email || "?").charAt(0).toUpperCase()}</div>
                                    <div style={{ flex: 1 }}>
                                        <span style={{ color: "var(--assess-text)", fontSize: "0.85rem", fontWeight: 500 }}>{inv.full_name || inv.name || inv.email}</span>
                                        {inv.email && inv.full_name && <span style={{ color: "var(--assess-text-faint)", fontSize: "0.78rem", marginLeft: 8 }}>{inv.email}</span>}
                                    </div>
                                    {inv.status && <span style={{ ...badgeStyle, background: inv.status === "completed" ? "rgba(16,185,129,0.1)" : "rgba(245,158,11,0.1)", color: inv.status === "completed" ? "#10B981" : "#F59E0B" }}>{inv.status}</span>}
                                    <button onClick={() => handleRemove(invId)} style={{ ...iconActionStyle, color: "#F87171" }}><Trash2 size={14} /></button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

// ════════════════════════════════════════
//  TAB: Classes
// ════════════════════════════════════════
function ClassesTab({ assessmentId, setError, setSuccess }) {
    const [assignedClasses, setAssignedClasses] = useState([]);
    const [allClasses, setAllClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [assigning, setAssigning] = useState(false);
    const [selectedToAssign, setSelectedToAssign] = useState([]);

    const fetchData = useCallback(async () => {
        try {
            const [assignedRes, allRes] = await Promise.all([getAssessmentClasses(assessmentId), getClasses()]);
            if (assignedRes.ok) setAssignedClasses(assignedRes.data.classes || assignedRes.data || []);
            if (allRes.ok) setAllClasses(allRes.data?.classes || allRes.data?.data || (Array.isArray(allRes.data) ? allRes.data : []));
        } catch { /* ignore */ }
        finally { setLoading(false); }
    }, [assessmentId]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const assignedIds = new Set(assignedClasses.map(c => c.id || c.class_id || c._id));
    const unassigned = allClasses.filter(c => !assignedIds.has(c.id || c._id));

    async function handleAssign() {
        if (selectedToAssign.length === 0) return;
        setAssigning(true);
        try {
            const { ok, data } = await assignAssessmentClasses(assessmentId, selectedToAssign);
            if (ok) { setSuccess(`${selectedToAssign.length} class(es) assigned!`); setSelectedToAssign([]); fetchData(); }
            else setError(data?.message || "Failed to assign");
        } finally { setAssigning(false); }
    }

    async function handleUnassign(classId) {
        const { ok, data } = await unassignAssessmentClass(assessmentId, classId);
        if (ok) { setSuccess("Class unassigned"); fetchData(); }
        else setError(data?.message || "Failed to unassign");
    }

    function toggleAssign(classId) {
        setSelectedToAssign(prev => prev.includes(classId) ? prev.filter(id => id !== classId) : [...prev, classId]);
    }

    if (loading) {
        return <div style={{ textAlign: "center", padding: 40 }}><Loader2 size={24} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>;
    }

    return (
        <div style={{ display: "grid", gap: 16 }}>
            {/* Assigned classes */}
            <div style={cardStyle}>
                <h3 style={{ ...sectionHeading, marginBottom: 12 }}>Assigned Classes ({assignedClasses.length})</h3>
                {assignedClasses.length === 0 ? (
                    <p style={{ color: "var(--assess-text-faint)", fontSize: "0.85rem", textAlign: "center", padding: 16 }}>No classes assigned yet.</p>
                ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                        {assignedClasses.map(c => {
                            const cid = c.id || c.class_id || c._id;
                            return (
                                <div key={cid} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "rgba(16,185,129,0.04)", border: "1px solid rgba(16,185,129,0.15)", borderRadius: 8 }}>
                                    <BookOpen size={16} style={{ color: "#10B981" }} />
                                    <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.88rem", fontWeight: 500 }}>{c.class_name || c.name}</span>
                                    {c.section && <span style={badgeStyle}>{c.section}</span>}
                                    {c.department && <span style={{ color: "var(--assess-text-faint)", fontSize: "0.78rem" }}>{c.department}</span>}
                                    <span style={{ color: "var(--assess-text-muted)", fontSize: "0.78rem" }}>{c.total_students || c.studentCount || 0} students</span>
                                    <button onClick={() => handleUnassign(cid)} style={{ ...iconActionStyle, color: "#F87171" }} title="Unassign"><Trash2 size={14} /></button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Assign new classes */}
            {unassigned.length > 0 && (
                <div style={cardStyle}>
                    <h3 style={{ ...sectionHeading, marginBottom: 12 }}>Assign More Classes</h3>
                    <div style={{ display: "grid", gap: 6, marginBottom: 12 }}>
                        {unassigned.map(c => {
                            const cid = c.id || c._id;
                            const isSelected = selectedToAssign.includes(cid);
                            return (
                                <label key={cid} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 8, border: isSelected ? "1px solid rgba(59,130,246,0.3)" : "1px solid var(--assess-border-light)", background: isSelected ? "rgba(59,130,246,0.06)" : "var(--assess-card-bg)", cursor: "pointer" }}>
                                    <input type="checkbox" checked={isSelected} onChange={() => toggleAssign(cid)} style={{ accentColor: "#3B82F6", width: 16, height: 16 }} />
                                    <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.88rem", fontWeight: 500 }}>{c.class_name || c.name}</span>
                                    {c.section && <span style={badgeStyle}>{c.section}</span>}
                                    <span style={{ color: "var(--assess-text-muted)", fontSize: "0.78rem" }}>{c.total_students || c.studentCount || 0} students</span>
                                </label>
                            );
                        })}
                    </div>
                    <button onClick={handleAssign} disabled={assigning || selectedToAssign.length === 0} style={{ ...primaryBtnStyle, opacity: selectedToAssign.length === 0 ? 0.5 : 1 }}>{assigning ? "Assigning…" : `Assign ${selectedToAssign.length} Class${selectedToAssign.length !== 1 ? "es" : ""}`}</button>
                </div>
            )}
        </div>
    );
}

// ════════════════════════════════════════
//  Styles (use CSS custom properties for theme support)
// ════════════════════════════════════════
const cardStyle = { background: "var(--assess-card-bg)", border: "1px solid var(--assess-border)", borderRadius: 12, padding: "16px 20px" };
const fieldStyle = { width: "100%", padding: "10px 14px", background: "var(--assess-field-bg)", border: "1px solid var(--assess-border-input)", borderRadius: 8, color: "var(--assess-text)", fontSize: "0.88rem", outline: "none", fontFamily: "inherit" };
const labelStyle = { display: "block", fontSize: "0.82rem", fontWeight: 500, color: "var(--assess-text-muted)", marginBottom: 6 };
const sectionHeading = { color: "var(--assess-text)", fontSize: "1rem", fontWeight: 600, margin: 0, display: "flex", alignItems: "center", gap: 8 };
const metaLabel = { display: "flex", alignItems: "center", gap: 4, color: "var(--assess-text-muted)", fontSize: "0.78rem" };
const metaValue = { color: "var(--assess-text)", fontSize: "0.9rem", fontWeight: 500, margin: "4px 0 0" };
const badgeStyle = { padding: "3px 10px", borderRadius: 100, fontSize: "0.72rem", fontWeight: 500, background: "var(--assess-badge-bg)", color: "var(--assess-text-muted)" };
const pillStyle = { padding: "4px 12px", borderRadius: 100, fontSize: "0.75rem", fontWeight: 500, background: "rgba(59,130,246,0.1)", color: "#3B82F6" };
const alertStyle = { display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: "var(--assess-card-bg)", border: "1px solid var(--assess-border)", borderLeft: "3px solid", borderRadius: 8 };
const backBtnStyle = { display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", color: "var(--assess-text-muted)", cursor: "pointer", fontSize: "0.85rem", padding: 0, fontFamily: "inherit" };
const closeBtnStyle = { background: "none", border: "none", color: "var(--assess-text-muted)", cursor: "pointer", padding: 4 };
const addBtnStyle = { display: "inline-flex", alignItems: "center", gap: 5, padding: "7px 14px", background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.82rem", fontWeight: 500, fontFamily: "inherit" };
const iconActionStyle = { background: "none", border: "none", color: "var(--assess-text-muted)", cursor: "pointer", padding: 6, borderRadius: 6 };
const primaryBtnStyle = { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", background: "#3B82F6", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontSize: "0.88rem", fontWeight: 600, fontFamily: "inherit" };
const navBtnStyle = { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", background: "var(--assess-nav-bg)", border: "1px solid var(--assess-border-input)", borderRadius: 8, color: "var(--assess-text-dim)", cursor: "pointer", fontSize: "0.88rem", fontFamily: "inherit" };
const actionBtnGreen = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", background: "rgba(16,185,129,0.1)", color: "#10B981", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.82rem", fontWeight: 500, fontFamily: "inherit" };
const actionBtnGray = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", background: "rgba(100,116,139,0.1)", color: "var(--assess-text-muted)", border: "1px solid rgba(100,116,139,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.82rem", fontWeight: 500, fontFamily: "inherit" };
const actionBtnRed = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", background: "rgba(239,68,68,0.1)", color: "#F87171", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.82rem", fontWeight: 500, fontFamily: "inherit" };
const statCardStyle = { display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "16px 12px", background: "var(--assess-card-bg)", border: "1px solid var(--assess-border)", borderRadius: 12 };
const statNum = { fontSize: "1.2rem", fontWeight: 700, color: "var(--assess-text)" };
const statLbl = { fontSize: "0.78rem", color: "var(--assess-text-muted)" };
const overlayStyle = { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "var(--assess-overlay-bg)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 24 };
const modalStyle = { background: "var(--assess-modal-bg)", border: "1px solid var(--assess-border-input)", borderRadius: 16, padding: "24px 28px", width: "100%", maxHeight: "90vh", overflow: "hidden" };
const paginationBtnStyle = { padding: "6px 14px", background: "var(--assess-nav-bg)", border: "1px solid var(--assess-border-input)", borderRadius: 6, color: "var(--assess-text-dim)", cursor: "pointer", fontSize: "0.82rem", fontFamily: "inherit" };

