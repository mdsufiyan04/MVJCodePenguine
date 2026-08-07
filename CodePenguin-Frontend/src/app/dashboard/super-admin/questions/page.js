"use client";
import { useState, useEffect, useCallback } from "react";
import {
  Plus, Search, Eye, Edit3, Trash2, X, Loader2, AlertCircle, CheckCircle2,
  ListChecks, Upload, Download,
} from "lucide-react";
import { getQuestions, createQuestion, updateQuestion, deleteQuestion, bulkUploadQuestions, bulkUploadQuestionsFile, getQuestionBulkUploadSampleURL } from "@/lib/api";
import { useTheme } from "@/context/ThemeProvider";
import styles from "../superAdmin.module.css";

const DIFFICULTY_OPTIONS = [
  { value: "easy", label: "Easy", color: "#10B981" },
  { value: "medium", label: "Medium", color: "#F59E0B" },
  { value: "hard", label: "Hard", color: "#EF4444" },
];

export default function QuestionBankPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [search, setSearch] = useState("");
  const [filterDifficulty, setFilterDifficulty] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [viewQuestion, setViewQuestion] = useState(null);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);

  // MCQ form state
  const [form, setForm] = useState(emptyForm());
  const [submitting, setSubmitting] = useState(false);

  function emptyForm() {
    return {
      title: "", difficulty: "easy", subjectId: "", topic: "", marks: 1, negativeMarks: 0,
      tags: "", explanation: "", allowMultipleCorrectAnswers: false,
      options: [{ text: "", isCorrect: false }, { text: "", isCorrect: false }, { text: "", isCorrect: false }, { text: "", isCorrect: false }],
    };
  }

  const fetchQuestions = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { ok, data } = await getQuestions({ type: "mcq", difficulty: filterDifficulty, search, page, limit: 20 });
      if (ok) { setQuestions(data.questions || data.data || []); setTotalPages(data.totalPages || data.pagination?.totalPages || 1); }
      else { setQuestions([]); setError(data?.message || "Failed to load questions"); }
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  }, [search, filterDifficulty, page]);

  useEffect(() => { fetchQuestions(); }, [fetchQuestions]);

  function updateForm(updates) { setForm((prev) => ({ ...prev, ...updates })); }

  function openCreate() { setEditingQuestion(null); setForm(emptyForm()); setShowForm(true); }

  function openEdit(q) {
    setEditingQuestion(q);
    setForm({
      title: q.title || "", difficulty: q.difficulty || "easy",
      subjectId: q.subjectId || q.subject_id || "", topic: q.topic || "",
      marks: q.marks || 1, negativeMarks: q.negativeMarks || q.negative_marks || 0,
      tags: (q.tags || []).join(", "), explanation: q.explanation || "",
      allowMultipleCorrectAnswers: q.allowMultipleCorrectAnswers || q.allow_multiple_correct_answers || false,
      options: q.options?.length >= 2 ? q.options : [{ text: "", isCorrect: false }, { text: "", isCorrect: false }, { text: "", isCorrect: false }, { text: "", isCorrect: false }],
    });
    setShowForm(true);
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    if (!form.title.trim()) { setError("Title is required"); return; }
    if (!form.options.some((o) => o.isCorrect)) { setError("At least one option must be correct"); return; }
    if (form.options.some((o) => !o.text.trim())) { setError("All options must have text"); return; }
    setSubmitting(true); setError(null);

    const payload = {
      title: form.title, type: "mcq", difficulty: form.difficulty, marks: form.marks,
      negativeMarks: form.negativeMarks, explanation: form.explanation,
      allowMultipleCorrectAnswers: form.allowMultipleCorrectAnswers,
      options: form.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
    };
    if (form.subjectId) payload.subjectId = form.subjectId;
    if (form.topic) payload.topic = form.topic;
    if (form.tags.trim()) payload.tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);

    try {
      const apiFn = editingQuestion ? updateQuestion.bind(null, editingQuestion.id || editingQuestion._id) : createQuestion;
      const { ok, data } = await apiFn(payload);
      if (ok) { setSuccess(editingQuestion ? "Question updated" : "Question created"); setShowForm(false); fetchQuestions(); setTimeout(() => setSuccess(null), 2000); }
      else setError(data?.message || "Failed to save question");
    } catch { setError("Network error"); }
    finally { setSubmitting(false); }
  }

  async function handleDelete(q) {
    if (!confirm("Delete this question? This action soft-deletes it.")) return;
    try {
      const { ok, data } = await deleteQuestion(q.id || q._id);
      if (ok) { setSuccess("Question deleted"); fetchQuestions(); setTimeout(() => setSuccess(null), 2000); }
      else setError(data?.message || "Failed to delete");
    } catch { setError("Network error"); }
  }

  async function handleBulkUpload() {
    setBulkUploading(true); setError(null); setBulkResult(null);
    try {
      let res;
      if (bulkFile) { res = await bulkUploadQuestionsFile(bulkFile); }
      else { setError("Select a file to upload"); setBulkUploading(false); return; }
      if (res.ok) { setBulkResult(res.data); fetchQuestions(); }
      else setError(res.data?.message || "Bulk upload failed");
    } catch { setError("Network error"); }
    finally { setBulkUploading(false); }
  }

  // Options helpers
  function addOption() { updateForm({ options: [...form.options, { text: "", isCorrect: false }] }); }
  function updateOption(i, updates) {
    const newOpts = form.options.map((o, idx) => (idx === i ? { ...o, ...updates } : o));
    if (updates.isCorrect && !form.allowMultipleCorrectAnswers) newOpts.forEach((o, idx) => { if (idx !== i) o.isCorrect = false; });
    updateForm({ options: newOpts });
  }
  function removeOption(i) { if (form.options.length <= 2) return; updateForm({ options: form.options.filter((_, idx) => idx !== i) }); }

  const diffInfo = (d) => DIFFICULTY_OPTIONS.find((o) => o.value === d) || { label: d, color: "#94A3B8" };

  return (
    <div className={styles.page}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 className={styles.pageTitle} style={{ margin: 0 }}>Question Bank</h1>
          <p style={{ color: isLight ? "#4a5568" : "#94A3B8", fontSize: "0.85rem", margin: "4px 0 0" }}>Create and manage MCQ questions for assessments</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => { setShowBulkUpload(true); setBulkResult(null); setBulkFile(null); }} style={secondaryBtnStyle}><Upload size={16} /> Bulk Upload</button>
          <button onClick={openCreate} style={primaryBtnStyle}><Plus size={16} /> Create Question</button>
        </div>
      </div>

      {/* Alerts */}
      {error && <div style={{ ...alertStyle, borderLeftColor: "#F87171", marginBottom: 16 }}><AlertCircle size={18} style={{ color: "#F87171", flexShrink: 0 }} /><span style={{ color: "#F87171" }}>{error}</span><button onClick={() => setError(null)} style={getCloseBtnStyle(isLight)}><X size={14} /></button></div>}
      {success && <div style={{ ...alertStyle, borderLeftColor: "#10B981", marginBottom: 16 }}><CheckCircle2 size={18} style={{ color: "#10B981", flexShrink: 0 }} /><span style={{ color: "#10B981" }}>{success}</span></div>}

      {/* Filters */}
      <div style={{ ...getCardStyle(isLight), display: "flex", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={16} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#64748B" }} />
          <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search questions..." style={{ ...getFieldStyle(isLight), paddingLeft: 36 }} />
        </div>
        <select value={filterDifficulty} onChange={(e) => { setFilterDifficulty(e.target.value); setPage(1); }} style={{ ...getFieldStyle(isLight), width: 140, cursor: "pointer" }}>
          <option value="">All Levels</option>
          {DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
      </div>

      {/* Table */}
      <div style={getCardStyle(isLight)}>
        {loading ? (
          <div style={{ textAlign: "center", padding: 40 }}><Loader2 size={24} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>
        ) : questions.length === 0 ? (
          <div style={{ textAlign: "center", padding: 40, color: isLight ? "#4a5568" : "#94A3B8" }}>No questions found. Create your first question!</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>{["Title", "Difficulty", "Marks", "Topic", "Tags", "Actions"].map((h) => <th key={h} style={getThStyle(isLight)}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {questions.map((q) => {
                  const di = diffInfo(q.difficulty);
                  return (
                    <tr key={q.id || q._id} style={{ borderBottom: isLight ? "1px solid rgba(0,0,0,0.06)" : "1px solid rgba(255,255,255,0.04)" }}>
                      <td style={tdStyle}><span style={{ color: isLight ? "#1a202c" : "#E2E8F0", fontWeight: 500 }}>{q.title}</span></td>
                      <td style={tdStyle}><span style={{ ...badgeStyle, background: `${di.color}18`, color: di.color }}>{di.label}</span></td>
                      <td style={tdStyle}><span style={{ color: isLight ? "#4a5568" : "#CBD5E1" }}>{q.marks || 1}</span></td>
                      <td style={tdStyle}><span style={{ color: isLight ? "#718096" : "#94A3B8" }}>{q.topic || "—"}</span></td>
                      <td style={tdStyle}>{(q.tags || []).slice(0, 3).map((t) => <span key={t} style={{ ...badgeStyle, background: "rgba(139,92,246,0.1)", color: "#A78BFA", marginRight: 4 }}>{t}</span>)}</td>
                      <td style={tdStyle}>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button onClick={() => setViewQuestion(q)} style={iconActionStyle} title="View"><Eye size={16} /></button>
                          <button onClick={() => openEdit(q)} style={iconActionStyle} title="Edit"><Edit3 size={16} /></button>
                          <button onClick={() => handleDelete(q)} style={{ ...iconActionStyle, color: "#F87171" }} title="Delete"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 0", borderTop: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.06)" }}>
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ ...getPaginationBtnStyle(isLight), opacity: page <= 1 ? 0.4 : 1 }}>Previous</button>
            <span style={{ fontSize: "0.82rem", color: isLight ? "#4a5568" : "#94A3B8" }}>Page {page} of {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ ...getPaginationBtnStyle(isLight), opacity: page >= totalPages ? 0.4 : 1 }}>Next</button>
          </div>
        )}
      </div>

      {/* ─── View Modal ─── */}
      {viewQuestion && (
        <div style={overlayStyle} onClick={() => setViewQuestion(null)}>
          <div style={getModalStyle(isLight)} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.07)", paddingBottom: 16, marginBottom: 16 }}>
              <h2 style={{ fontSize: "1.1rem", fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0", margin: 0 }}>Question Details</h2>
              <button onClick={() => setViewQuestion(null)} style={getCloseBtnStyle(isLight)}><X size={20} /></button>
            </div>
            <div style={{ display: "grid", gap: 16, maxHeight: "70vh", overflowY: "auto" }}>
              <div><span style={getViewLabel(isLight)}>Title</span><p style={getViewValue(isLight)}>{viewQuestion.title}</p></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div><span style={getViewLabel(isLight)}>Type</span><p style={getViewValue(isLight)}><span style={{ ...badgeStyle, background: "rgba(59,130,246,0.1)", color: "#3B82F6" }}>MCQ</span></p></div>
                <div><span style={getViewLabel(isLight)}>Difficulty</span><p style={getViewValue(isLight)}><span style={{ ...badgeStyle, background: `${diffInfo(viewQuestion.difficulty).color}18`, color: diffInfo(viewQuestion.difficulty).color }}>{diffInfo(viewQuestion.difficulty).label}</span></p></div>
                <div><span style={getViewLabel(isLight)}>Marks</span><p style={getViewValue(isLight)}>{viewQuestion.marks || 1}{viewQuestion.negativeMarks || viewQuestion.negative_marks ? <span style={{ color: "#F87171", marginLeft: 8 }}>(-{viewQuestion.negativeMarks || viewQuestion.negative_marks})</span> : null}</p></div>
              </div>
              {viewQuestion.topic && <div><span style={getViewLabel(isLight)}>Topic</span><p style={getViewValue(isLight)}>{viewQuestion.topic}</p></div>}
              {(viewQuestion.tags || []).length > 0 && <div><span style={getViewLabel(isLight)}>Tags</span><div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>{viewQuestion.tags.map((t) => <span key={t} style={{ ...badgeStyle, background: "rgba(139,92,246,0.1)", color: "#A78BFA" }}>{t}</span>)}</div></div>}
              {viewQuestion.options?.length > 0 && (
                <div><span style={getViewLabel(isLight)}>Options</span><div style={{ display: "grid", gap: 6, marginTop: 6 }}>{viewQuestion.options.map((o, i) => (
                  <div key={i} style={{ padding: "8px 12px", borderRadius: 8, background: o.isCorrect ? "rgba(16,185,129,0.08)" : (isLight ? "rgba(0,0,0,0.02)" : "rgba(255,255,255,0.02)"), border: o.isCorrect ? "1px solid rgba(16,185,129,0.2)" : (isLight ? "1px solid rgba(0,0,0,0.06)" : "1px solid rgba(255,255,255,0.06)"), display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 4, fontSize: "0.7rem", fontWeight: 600, background: o.isCorrect ? "#10B981" : "rgba(255,255,255,0.05)", color: o.isCorrect ? "#fff" : "#94A3B8" }}>{String.fromCharCode(65 + i)}</span>
                    <span style={{ color: isLight ? "#1a202c" : "#E2E8F0", fontSize: "0.85rem", flex: 1 }}>{o.text}</span>
                    {o.isCorrect && <span style={{ fontSize: "0.7rem", color: "#10B981" }}>✓ Correct</span>}
                  </div>
                ))}</div></div>
              )}
              {viewQuestion.explanation && <div><span style={getViewLabel(isLight)}>Explanation</span><p style={{ ...getViewValue(isLight), fontStyle: "italic" }}>{viewQuestion.explanation}</p></div>}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16, paddingTop: 16, borderTop: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.06)" }}>
              <button onClick={() => { openEdit(viewQuestion); setViewQuestion(null); }} style={secondaryBtnStyle}><Edit3 size={14} /> Edit</button>
              <button onClick={() => setViewQuestion(null)} style={getCancelBtnStyle(isLight)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Create / Edit MCQ Form ─── */}
      {showForm && (
        <div style={overlayStyle} onClick={() => setShowForm(false)}>
          <div style={{ ...getModalStyle(isLight), maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.07)", paddingBottom: 16, marginBottom: 16 }}>
              <h2 style={{ fontSize: "1.1rem", fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0", margin: 0 }}>{editingQuestion ? "Edit MCQ" : "Create MCQ"}</h2>
              <button onClick={() => setShowForm(false)} style={getCloseBtnStyle(isLight)}><X size={20} /></button>
            </div>
            <form onSubmit={handleFormSubmit} style={{ display: "grid", gap: 14, maxHeight: "70vh", overflowY: "auto", paddingRight: 8 }}>
              <div><label style={getLabelStyle(isLight)}>Question Title <span style={{ color: "#F87171" }}>*</span></label><textarea value={form.title} onChange={(e) => updateForm({ title: e.target.value })} placeholder="What is O(1)?" rows={3} style={{ ...getFieldStyle(isLight), resize: "vertical" }} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div><label style={getLabelStyle(isLight)}>Difficulty *</label><select value={form.difficulty} onChange={(e) => updateForm({ difficulty: e.target.value })} style={{ ...getFieldStyle(isLight), cursor: "pointer" }}>{DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></div>
                <div><label style={getLabelStyle(isLight)}>Marks</label><input type="number" min={0} value={form.marks} onChange={(e) => updateForm({ marks: Number(e.target.value) })} style={getFieldStyle(isLight)} /></div>
                <div><label style={getLabelStyle(isLight)}>Negative Marks</label><input type="number" min={0} step="0.01" value={form.negativeMarks} onChange={(e) => updateForm({ negativeMarks: Number(e.target.value) })} style={getFieldStyle(isLight)} /></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><label style={getLabelStyle(isLight)}>Subject ID <span style={{ fontSize: "0.72rem", color: "#64748B" }}>(optional)</span></label><input type="text" value={form.subjectId} onChange={(e) => updateForm({ subjectId: e.target.value })} placeholder="Subject UUID" style={getFieldStyle(isLight)} /></div>
                <div><label style={getLabelStyle(isLight)}>Topic</label><input type="text" value={form.topic} onChange={(e) => updateForm({ topic: e.target.value })} placeholder="e.g. Arrays" style={getFieldStyle(isLight)} /></div>
              </div>
              <div><label style={getLabelStyle(isLight)}>Tags <span style={{ fontSize: "0.72rem", color: "#64748B" }}>comma-separated</span></label><input type="text" value={form.tags} onChange={(e) => updateForm({ tags: e.target.value })} placeholder="dsa, arrays, time-complexity" style={getFieldStyle(isLight)} /></div>
              <div><label style={getLabelStyle(isLight)}>Explanation <span style={{ fontSize: "0.72rem", color: "#64748B" }}>shown after submission</span></label><textarea value={form.explanation} onChange={(e) => updateForm({ explanation: e.target.value })} placeholder="Array access is constant time" rows={2} style={{ ...getFieldStyle(isLight), resize: "vertical" }} /></div>

              {/* Options */}
              <div style={{ borderTop: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.06)", paddingTop: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <h4 style={{ fontSize: "0.82rem", fontWeight: 500, color: "#3B82F6", margin: 0 }}>Options <span style={{ color: "#F87171" }}>*</span></h4>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input type="checkbox" checked={form.allowMultipleCorrectAnswers} onChange={(e) => updateForm({ allowMultipleCorrectAnswers: e.target.checked })} style={{ accentColor: "#3B82F6" }} />
                    <span style={{ fontSize: "0.78rem", color: isLight ? "#4a5568" : "#94A3B8" }}>Multiple correct</span>
                  </label>
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {form.options.map((opt, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <input type={form.allowMultipleCorrectAnswers ? "checkbox" : "radio"} name="correct" checked={opt.isCorrect} onChange={() => updateOption(i, { isCorrect: form.allowMultipleCorrectAnswers ? !opt.isCorrect : true })} style={{ accentColor: "#10B981", width: 16, height: 16 }} />
                      <span style={{ width: 22, textAlign: "center", fontSize: "0.82rem", fontWeight: 600, color: "#94A3B8" }}>{String.fromCharCode(65 + i)}</span>
                      <input type="text" value={opt.text} onChange={(e) => updateOption(i, { text: e.target.value })} placeholder={`Option ${String.fromCharCode(65 + i)}`} style={{ ...getFieldStyle(isLight), flex: 1 }} />
                      {form.options.length > 2 && <button type="button" onClick={() => removeOption(i)} style={{ ...iconActionStyle, color: "#F87171" }}><Trash2 size={14} /></button>}
                    </div>
                  ))}
                  <button type="button" onClick={addOption} style={addBtnStyle}><Plus size={14} /> Add Option</button>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, paddingTop: 14, borderTop: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.06)" }}>
                <button type="button" onClick={() => setShowForm(false)} style={getCancelBtnStyle(isLight)}>Cancel</button>
                <button type="submit" disabled={submitting} style={{ ...primaryBtnStyle, gap: 6 }}>{submitting ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : null}{submitting ? "Saving…" : editingQuestion ? "Update" : "Create"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Bulk Upload Modal ─── */}
      {showBulkUpload && (
        <div style={overlayStyle} onClick={() => setShowBulkUpload(false)}>
          <div style={{ ...getModalStyle(isLight), maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.07)", paddingBottom: 16, marginBottom: 16 }}>
              <h2 style={{ fontSize: "1.1rem", fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0", margin: 0 }}>Bulk Upload MCQs (CSV)</h2>
              <button onClick={() => setShowBulkUpload(false)} style={getCloseBtnStyle(isLight)}><X size={20} /></button>
            </div>
            <div style={{ display: "grid", gap: 14 }}>
              <p style={{ color: isLight ? "#4a5568" : "#94A3B8", fontSize: "0.85rem", margin: 0 }}>Upload a CSV file containing MCQ questions.</p>
              <a href={getQuestionBulkUploadSampleURL()} target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#3B82F6", fontSize: "0.85rem", textDecoration: "none" }}><Download size={14} /> Download Sample CSV</a>
              <div>
                <label style={getLabelStyle(isLight)}>CSV File</label>
                <input type="file" accept=".csv" onChange={(e) => setBulkFile(e.target.files?.[0] || null)} style={{ color: isLight ? "#1a202c" : "#E2E8F0", fontSize: "0.85rem" }} />
              </div>
              {bulkResult && (
                <div style={{ borderRadius: 8, border: bulkResult.summary?.failed > 0 ? "1px solid rgba(248,113,113,0.2)" : "1px solid rgba(16,185,129,0.2)", overflow: "hidden" }}>
                  <div style={{ padding: 12, background: bulkResult.summary?.failed > 0 ? "rgba(248,113,113,0.08)" : "rgba(16,185,129,0.08)" }}>
                    <p style={{ color: bulkResult.summary?.failed > 0 ? "#F87171" : "#10B981", fontWeight: 600, fontSize: "0.85rem", margin: "0 0 4px" }}>{bulkResult.message || "Upload complete"}</p>
                    {bulkResult.summary && <p style={{ color: "#94A3B8", fontSize: "0.78rem", margin: 0 }}>Total: {bulkResult.summary.total} | Success: {bulkResult.summary.success} | Failed: {bulkResult.summary.failed}</p>}
                  </div>
                  {bulkResult.results?.length > 0 && (
                    <div style={{ maxHeight: 200, overflowY: "auto", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                      {bulkResult.results.map((r, i) => (
                        <div key={i} style={{ padding: "8px 12px", borderBottom: "1px solid rgba(255,255,255,0.04)", display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <span style={{ fontSize: "0.72rem", fontWeight: 600, padding: "2px 6px", borderRadius: 4, flexShrink: 0, background: r.status === "success" ? "rgba(16,185,129,0.15)" : "rgba(248,113,113,0.15)", color: r.status === "success" ? "#10B981" : "#F87171" }}>Row {r.row}</span>
                          <div style={{ flex: 1 }}>
                            <span style={{ color: "#E2E8F0", fontSize: "0.8rem" }}>{r.title || "—"}</span>
                            {r.error && <p style={{ color: "#F87171", fontSize: "0.75rem", margin: "2px 0 0" }}>⚠ {r.error}</p>}
                          </div>
                          <span style={{ fontSize: "0.72rem", color: r.status === "success" ? "#10B981" : "#F87171" }}>{r.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button onClick={() => setShowBulkUpload(false)} style={getCancelBtnStyle(isLight)}>Close</button>
                <button onClick={handleBulkUpload} disabled={bulkUploading || !bulkFile} style={{ ...primaryBtnStyle, opacity: !bulkFile ? 0.5 : 1 }}>{bulkUploading ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Upload size={16} />} {bulkUploading ? "Uploading…" : "Upload"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Styles ──
function getCardStyle(isLight) {
  return { background: isLight ? "#ffffff" : "rgba(255,255,255,0.02)", border: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.07)", borderRadius: 12, padding: "16px 20px" };
}
function getFieldStyle(isLight) {
  return { width: "100%", padding: "10px 14px", background: isLight ? "#ffffff" : "#1E293B", border: isLight ? "1px solid rgba(0,0,0,0.12)" : "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: isLight ? "#1a202c" : "#E2E8F0", fontSize: "0.88rem", outline: "none", fontFamily: "inherit" };
}
function getLabelStyle(isLight) {
  return { display: "block", fontSize: "0.82rem", fontWeight: 500, color: isLight ? "#4a5568" : "#94A3B8", marginBottom: 6 };
}
const alertStyle = { display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.07)", borderLeft: "3px solid", borderRadius: 8 };
const primaryBtnStyle = { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", background: "linear-gradient(135deg, #3B82F6, #8B5CF6)", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontSize: "0.88rem", fontWeight: 600, fontFamily: "inherit" };
const secondaryBtnStyle = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.85rem", fontWeight: 500, fontFamily: "inherit" };
function getCancelBtnStyle(isLight) {
  return { padding: "10px 20px", background: isLight ? "#f7fafc" : "rgba(255,255,255,0.04)", border: isLight ? "1px solid rgba(0,0,0,0.12)" : "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: isLight ? "#4a5568" : "#94A3B8", cursor: "pointer", fontSize: "0.88rem", fontFamily: "inherit" };
}
const addBtnStyle = { display: "inline-flex", alignItems: "center", gap: 5, padding: "7px 14px", background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.82rem", fontWeight: 500, fontFamily: "inherit" };
function getCloseBtnStyle(isLight) {
  return { background: "none", border: "none", color: isLight ? "#4a5568" : "#94A3B8", cursor: "pointer", padding: 4 };
}
const iconActionStyle = { background: "none", border: "none", color: "#94A3B8", cursor: "pointer", padding: 6, borderRadius: 6 };
const badgeStyle = { padding: "3px 10px", borderRadius: 100, fontSize: "0.72rem", fontWeight: 500 };
function getThStyle(isLight) {
  return { textAlign: "left", padding: "12px 16px", borderBottom: isLight ? "1px solid rgba(0,0,0,0.08)" : "1px solid rgba(255,255,255,0.06)", fontSize: "0.75rem", fontWeight: 600, color: isLight ? "#718096" : "#94A3B8", textTransform: "uppercase", letterSpacing: "0.05em" };
}
const tdStyle = { padding: "12px 16px", fontSize: "0.85rem" };
function getPaginationBtnStyle(isLight) {
  return { padding: "6px 14px", background: isLight ? "#f7fafc" : "rgba(255,255,255,0.04)", border: isLight ? "1px solid rgba(0,0,0,0.12)" : "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: isLight ? "#4a5568" : "#CBD5E1", cursor: "pointer", fontSize: "0.82rem", fontFamily: "inherit" };
}
const overlayStyle = { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 24 };
function getModalStyle(isLight) {
  return { background: isLight ? "#ffffff" : "#0F172A", border: isLight ? "1px solid rgba(0,0,0,0.1)" : "1px solid rgba(255,255,255,0.1)", borderRadius: 16, padding: "24px 28px", maxWidth: 600, width: "100%", maxHeight: "90vh", overflow: "hidden", boxShadow: isLight ? "0 24px 64px rgba(0,0,0,0.15)" : "none" };
}
function getViewLabel(isLight) {
  return { display: "block", color: isLight ? "#718096" : "#94A3B8", fontSize: "0.78rem", marginBottom: 4 };
}
function getViewValue(isLight) {
  return { color: isLight ? "#1a202c" : "#E2E8F0", fontSize: "0.88rem", margin: 0, fontWeight: 500 };
}
