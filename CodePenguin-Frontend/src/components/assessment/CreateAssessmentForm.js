"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    ArrowLeft, ArrowRight, Check, Loader2, AlertCircle, CheckCircle2,
    Plus, Trash2, X, Clock, Calendar, GripVertical, Search,
    Users, Mail, Package, Shuffle, Upload, FileText, Eye, ChevronDown,
} from "lucide-react";
import {
    createAssessment, updateAssessment, getAssessmentById,
    getClasses, getQuestions, getOrgClassStudents,
    getBatches, getBatchById, getSubjects, bulkUploadQuestionsFile,
    getQuestionBulkUploadSampleURL,
} from "@/lib/api";

const STEPS = ["Details", "Sections", "Add Questions", "Assign Students"];
const DIFFICULTY_OPTIONS = [
    { value: "easy", label: "Easy", color: "#10B981" },
    { value: "medium", label: "Medium", color: "#F59E0B" },
    { value: "hard", label: "Hard", color: "#EF4444" },
];
const Q_TABS = [
    { key: "BATCH", label: "From Batch", icon: Package, desc: "Pick from uploaded batch" },
    { key: "CUSTOM", label: "Hand-Pick", icon: Search, desc: "Choose from question bank" },
    { key: "RANDOM", label: "Random Pick", icon: Shuffle, desc: "Auto-select by filters" },
    { key: "UPLOAD", label: "Upload CSV", icon: Upload, desc: "Upload & add inline" },
];

/**
 * Shared Create Assessment Form. Props: { role, basePath }
 */
export default function CreateAssessmentForm({ role = "admin", basePath = "/dashboard/admin/assessments" }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const editId = searchParams.get("edit");
    const isEdit = Boolean(editId);
    const [editLoading, setEditLoading] = useState(false);
    const [step, setStep] = useState(1);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    // ── Dropdown data (loaded on mount) ──
    const [subjects, setSubjects] = useState([]);
    const [classes, setClasses] = useState([]);
    const [batches, setBatches] = useState([]);
    const dataLoaded = useRef(false);

    // ── Step 1: Details ──
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [durationMinutes, setDurationMinutes] = useState(60);
    const [questionsPerStudent, setQuestionsPerStudent] = useState("");
    const [statusChoice, setStatusChoice] = useState("draft");
    const [allowBackAndForth, setAllowBackAndForth] = useState(true);
    const [shuffleQuestions, setShuffleQuestions] = useState(false);
    const [shuffleOptions, setShuffleOptions] = useState(false);
    const [isOpenToAll, setIsOpenToAll] = useState(false);
    const [enableScreenRecording, setEnableScreenRecording] = useState(false);
    const [enableVideoRecording, setEnableVideoRecording] = useState(false);
    const [enableAudioRecording, setEnableAudioRecording] = useState(false);
    const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(false);
    const [defaultNegativeType, setDefaultNegativeType] = useState("fixed");
    const [defaultNegativeValue, setDefaultNegativeValue] = useState(0.25);

    // ── Step 2: Sections ──
    const [sections, setSections] = useState([
        { id: "sec-1", title: "Section A - MCQ", section_time_limit: 30, negative_marking_enabled: false },
    ]);

    // ── Step 3: Question Groups (accumulated across all tabs) ──
    const [questionGroups, setQuestionGroups] = useState([]);
    const [activeQTab, setActiveQTab] = useState("BATCH");

    // Tab A: Batch
    const [batchSelBatch, setBatchSelBatch] = useState("");
    const [batchSelSection, setBatchSelSection] = useState("");
    const [batchSelMarks, setBatchSelMarks] = useState(1);
    const [batchPreview, setBatchPreview] = useState(null);
    const [batchPreviewLoading, setBatchPreviewLoading] = useState(false);

    // Tab B: Custom (hand-pick)
    const [bankQuestions, setBankQuestions] = useState([]);
    const [bankLoading, setBankLoading] = useState(false);
    const [bankSearch, setBankSearch] = useState("");
    const [bankDifficulty, setBankDifficulty] = useState("");
    const [bankType, setBankType] = useState("mcq");
    const [bankPage, setBankPage] = useState(1);
    const [bankTotalPages, setBankTotalPages] = useState(1);
    const [bankSelected, setBankSelected] = useState([]);
    const [customSection, setCustomSection] = useState("");
    const [customMarks, setCustomMarks] = useState(1);

    // Tab C: Random
    const [randType, setRandType] = useState("mcq");
    const [randDifficulty, setRandDifficulty] = useState("");
    const [randSubject, setRandSubject] = useState("");
    const [randCount, setRandCount] = useState(10);
    const [randMarks, setRandMarks] = useState(1);
    const [randSection, setRandSection] = useState("");

    // Tab D: Upload CSV
    const [csvFile, setCsvFile] = useState(null);
    const [csvSubject, setCsvSubject] = useState("");
    const [csvSection, setCsvSection] = useState("");
    const [csvMarks, setCsvMarks] = useState(1);
    const [csvUploading, setCsvUploading] = useState(false);
    const [csvResult, setCsvResult] = useState(null);
    const fileInputRef = useRef(null);

    // ── Step 4: Assign Students ──
    const [selectedClassIds, setSelectedClassIds] = useState([]);
    const [invStudentSearch, setInvStudentSearch] = useState("");
    const [invSelectedClass, setInvSelectedClass] = useState("");
    const [invClassStudents, setInvClassStudents] = useState([]);
    const [invLoadingStudents, setInvLoadingStudents] = useState(false);
    const [invSelectedStudents, setInvSelectedStudents] = useState([]);

    // ══════ Load dropdown data on mount ══════
    useEffect(() => {
        if (dataLoaded.current) return;
        dataLoaded.current = true;
        Promise.all([
            getSubjects().then(({ ok, data }) => { if (ok) { const d = data?.data; setSubjects(Array.isArray(d) ? d : (data.subjects || [])); } }),
            getClasses().then(({ ok, data }) => { if (ok) { const d = data?.data; setClasses(Array.isArray(d) ? d : (data.classes || [])); } }),
            getBatches({ limit: 100 }).then(({ ok, data }) => { if (ok) { const d = data?.data; setBatches(d?.batches || (Array.isArray(d) ? d : (data.batches || []))); } }),
        ]);
    }, []);

    // ══════ Edit mode: pre-fill form ══════
    useEffect(() => {
        if (!editId) return;
        setEditLoading(true);
        getAssessmentById(editId).then(({ ok, data }) => {
            if (!ok) { setError(data?.error || "Failed to load assessment"); setEditLoading(false); return; }
            const a = data?.assessment || data?.data?.assessment || data;
            // Step 1: Details
            setTitle(a.title || "");
            setDescription(a.description || "");
            setSubjectId(a.subject_id || "");
            setStartTime(a.start_time ? a.start_time.slice(0, 16) : "");
            setEndTime(a.end_time ? a.end_time.slice(0, 16) : "");
            setDurationMinutes(a.duration_minutes || 60);
            setQuestionsPerStudent(a.questions_per_student ?? "");
            setStatusChoice(a.status || "draft");
            setAllowBackAndForth(a.allow_back_and_forth ?? true);
            setShuffleQuestions(a.shuffle_questions ?? false);
            setShuffleOptions(a.shuffle_options ?? false);
            setIsOpenToAll(a.is_open_to_all ?? false);
            setEnableScreenRecording(a.enable_screen_recording ?? false);
            setEnableVideoRecording(a.enable_video_recording ?? false);
            setEnableAudioRecording(a.enable_audio_recording ?? false);
            setNegativeMarkingEnabled(a.negative_marking_enabled ?? false);
            setDefaultNegativeType(a.default_negative_type || "fixed");
            setDefaultNegativeValue(a.default_negative_value ?? 0.25);
            // Step 2: Sections
            if (a.sections?.length) {
                setSections(a.sections.map((s) => ({
                    id: s.id || `sec-${Date.now()}-${Math.random()}`,
                    title: s.title, section_time_limit: s.section_time_limit || null,
                    negative_marking_enabled: s.negative_marking_enabled ?? false,
                })));
            }
            // Step 3: Questions (show as existing groups — read-only summary)
            if (a.questions?.length) {
                setQuestionGroups(a.questions.map((q) => ({
                    selection_mode: "CUSTOM", section_ref: a.sections?.[0]?.title || "Section A",
                    custom_questions: [{ question_id: q.question_id || q.id, marks: q.marks || 1 }],
                    _label: q.title || q.question_id?.slice(0, 16) || "Question",
                })));
            }
            // Step 4: Class IDs + Invitees
            if (a.class_ids?.length) setSelectedClassIds(a.class_ids);
            if (a.invitees?.length) setInvSelectedStudents(a.invitees.map((inv) => ({
                user_id: inv.user_id, email: inv.email, full_name: inv.full_name,
            })));
            setEditLoading(false);
        }).catch(() => { setError("Network error loading assessment"); setEditLoading(false); });
    }, [editId]);

    // ══════ Fetch students when class selected for invitees ══════
    useEffect(() => {
        if (!invSelectedClass) { setInvClassStudents([]); return; }
        setInvLoadingStudents(true);
        getOrgClassStudents(invSelectedClass).then(({ ok, data }) => {
            if (ok) setInvClassStudents(data.students || data || []);
        }).finally(() => setInvLoadingStudents(false));
    }, [invSelectedClass]);

    // ══════ Fetch question bank ══════
    const fetchBank = useCallback(async () => {
        setBankLoading(true);
        try {
            const params = { page: bankPage, limit: 15 };
            if (bankSearch.trim()) params.search = bankSearch;
            if (bankDifficulty) params.difficulty = bankDifficulty;
            if (bankType) params.type = bankType;
            const { ok, data } = await getQuestions(params);
            if (ok) {
                setBankQuestions(data.questions || data.data || []);
                setBankTotalPages(data.pagination?.total_pages || data.totalPages || 1);
            }
        } catch { /* */ }
        finally { setBankLoading(false); }
    }, [bankSearch, bankDifficulty, bankType, bankPage]);

    useEffect(() => {
        if (activeQTab === "CUSTOM") fetchBank();
    }, [activeQTab, fetchBank]);

    // ══════ Helpers ══════
    function addSection() {
        const letter = String.fromCharCode(65 + sections.length);
        setSections([...sections, { id: `sec-${Date.now()}`, title: `Section ${letter}`, section_time_limit: 30, negative_marking_enabled: false }]);
    }
    function removeSection(idx) { setSections(sections.filter((_, i) => i !== idx)); }
    function updateSection(idx, updates) { setSections(sections.map((s, i) => i === idx ? { ...s, ...updates } : s)); }
    function removeGroup(idx) { setQuestionGroups(questionGroups.filter((_, i) => i !== idx)); }

    const toggleBankQ = (q) => {
        const qId = q.id || q._id;
        setBankSelected((prev) => prev.some((s) => s.id === qId) ? prev.filter((s) => s.id !== qId) : [...prev, { id: qId, title: q.title, difficulty: q.difficulty, type: q.type }]);
    };

    const diffInfo = (d) => DIFFICULTY_OPTIONS.find((o) => o.value === d) || { label: d || "—", color: "var(--assess-text-muted)" };
    const sectionOptions = sections.map((s) => ({ value: s.title, label: s.title }));
    const subjectName = (id) => subjects.find((s) => (s.id || s._id) === id)?.display_name || subjects.find((s) => (s.id || s._id) === id)?.name || id?.slice(0, 8);

    // ══════ Tab A: Preview batch ══════
    async function previewBatch() {
        if (!batchSelBatch) return;
        setBatchPreviewLoading(true);
        try {
            const { ok, data } = await getBatchById(batchSelBatch);
            if (ok) setBatchPreview(data.questions || data.data?.questions || []);
        } catch { /* */ }
        finally { setBatchPreviewLoading(false); }
    }

    // ══════ Tab A: Add batch ══════
    function addBatchGroup() {
        if (!batchSelBatch || !batchSelSection) { setError("Select a batch and section"); return; }
        setQuestionGroups([...questionGroups, {
            selection_mode: "BATCH", batch_id: batchSelBatch, section_ref: batchSelSection, marks: Number(batchSelMarks),
            _label: batches.find((b) => (b.id || b._id) === batchSelBatch)?.file_name || batchSelBatch.slice(0, 12),
        }]);
        setBatchSelBatch(""); setBatchPreview(null);
    }

    // ══════ Tab B: Add custom ══════
    function addCustomGroup() {
        if (bankSelected.length === 0 || !customSection) { setError("Select questions and a section"); return; }
        setQuestionGroups([...questionGroups, {
            selection_mode: "CUSTOM", section_ref: customSection,
            custom_questions: bankSelected.map((q) => ({ question_id: q.id, marks: Number(customMarks) })),
            _label: `${bankSelected.length} hand-picked`,
        }]);
        setBankSelected([]);
    }

    // ══════ Tab C: Add random ══════
    function addRandomGroup() {
        if (!randSection) { setError("Select a section"); return; }
        setQuestionGroups([...questionGroups, {
            selection_mode: "RANDOM", section_ref: randSection,
            question_type: randType, difficulty_level: randDifficulty || undefined,
            subject_id: randSubject || undefined, number_of_questions: Number(randCount), marks: Number(randMarks),
            _label: `${randCount} random ${randDifficulty || "any"} ${randType}`,
        }]);
    }

    // ══════ Tab D: Upload CSV ══════
    async function handleCsvUpload() {
        if (!csvFile || !csvSection) { setError("Select a CSV file and section"); return; }
        setCsvUploading(true); setCsvResult(null);
        try {
            const { ok, data } = await bulkUploadQuestionsFile(csvFile, csvSubject || undefined);
            if (ok) {
                const inner = data?.data || data;
                const batchId = inner?.batchId || inner?.batch_id || data?.batchId || data?.batch_id;
                const summary = inner?.summary || data?.summary || {};
                setCsvResult({ batchId, summary, results: inner?.results || data?.results || [] });
                // Auto-add as BATCH group
                if (batchId) {
                    setQuestionGroups(prev => [...prev, {
                        selection_mode: "BATCH", batch_id: batchId, section_ref: csvSection, marks: Number(csvMarks),
                        _label: `Uploaded: ${csvFile.name} (${summary.success || 0} Qs)`,
                    }]);
                    // Refresh batches dropdown
                    getBatches({ limit: 100 }).then(({ ok, data }) => {
                        if (ok) { const d = data?.data; setBatches(d?.batches || (Array.isArray(d) ? d : (data.batches || []))); }
                    });
                }
                setCsvFile(null);
            } else {
                setError(data?.error || data?.message || "Upload failed");
            }
        } catch { setError("Network error during upload"); }
        finally { setCsvUploading(false); }
    }

    // ══════ Toggle class ══════
    function toggleClass(classId) {
        setSelectedClassIds((prev) => prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]);
    }
    function toggleInvStudent(sid) {
        setInvSelectedStudents((prev) => {
            const exists = prev.find((s) => s.user_id === sid);
            if (exists) return prev.filter((s) => s.user_id !== sid);
            const student = invClassStudents.find((s) => (s.id || s.user_id || s._id) === sid);
            return [...prev, { user_id: sid, email: student?.email, full_name: student?.fullName || student?.full_name || student?.name }];
        });
    }

    // ══════ Submit ══════
    async function handleSubmit() {
        setError(null);
        if (!title.trim()) { setError("Title is required"); setStep(1); return; }
        if (sections.length === 0) { setError("At least one section is required"); setStep(2); return; }

        setSubmitting(true);
        const payload = {
            title,
            description: description || null,
            subject_id: subjectId || null,
            start_time: startTime || undefined,
            end_time: endTime || undefined,
            duration_minutes: durationMinutes || undefined,
            questions_per_student: questionsPerStudent ? Number(questionsPerStudent) : undefined,
            status: statusChoice,
            allow_back_and_forth: allowBackAndForth,
            shuffle_questions: shuffleQuestions,
            shuffle_options: shuffleOptions,
            is_open_to_all: isOpenToAll,
            enable_screen_recording: enableScreenRecording,
            enable_video_recording: enableVideoRecording,
            enable_audio_recording: enableAudioRecording,
            negative_marking_enabled: negativeMarkingEnabled,
            ...(negativeMarkingEnabled && { default_negative_type: defaultNegativeType, default_negative_value: defaultNegativeValue }),
            ...(!isEdit && {
                sections: sections.map((s, i) => ({
                    title: s.title,
                    description: null,
                    display_order: i,
                    section_time_limit: s.section_time_limit || null,
                    negative_marking_enabled: s.negative_marking_enabled ?? null,
                })),
                questions: questionGroups.map((g) => {
                    const base = { selection_mode: g.selection_mode, section_ref: g.section_ref };
                    if (g.selection_mode === "CUSTOM") base.custom_questions = g.custom_questions;
                    else if (g.selection_mode === "RANDOM") {
                        base.question_type = g.question_type; base.difficulty_level = g.difficulty_level;
                        base.subject_id = g.subject_id; base.number_of_questions = g.number_of_questions; base.marks = g.marks;
                    } else if (g.selection_mode === "BATCH") {
                        base.batch_id = g.batch_id; base.marks = g.marks;
                    }
                    return base;
                }),
                invitees: invSelectedStudents,
                class_ids: selectedClassIds,
            }),
        };
        // Strip undefined keys only (keep null values)
        Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

        try {
            const { ok, data } = isEdit
                ? await updateAssessment(editId, payload)
                : await createAssessment(payload);
            if (ok) {
                setSuccess(isEdit ? "Assessment updated!" : "Assessment created successfully!");
                setTimeout(() => router.push(basePath), 1500);
            } else { setError(data?.data?.error || data?.error || data?.message || `Failed to ${isEdit ? "update" : "create"} assessment`); }
        } catch { setError("Network error"); }
        finally { setSubmitting(false); }
    }

    // ══════════════════════════════════════════
    // RENDER
    // ══════════════════════════════════════════
    if (editLoading) {
        return <div style={{ maxWidth: 900, margin: "0 auto", textAlign: "center", padding: 60 }}><Loader2 size={32} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /><p style={{ color: "var(--assess-text-muted)", marginTop: 12 }}>Loading assessment…</p></div>;
    }

    return (
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
            {/* Header */}
            <div style={{ marginBottom: 24 }}>
                <button onClick={() => router.push(basePath)} style={backBtnStyle}><ArrowLeft size={16} /> Back to Assessments</button>
                <h1 style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--assess-text)", margin: "12px 0 4px" }}>{isEdit ? "Edit Assessment" : "Create Assessment"}</h1>
                <p style={{ color: "var(--assess-text-muted)", fontSize: "0.85rem" }}>Step {step} of {STEPS.length}: {STEPS[step - 1]}</p>
            </div>

            {/* Alerts */}
            {error && <div style={{ ...alertStyle, borderLeftColor: "#F87171", marginBottom: 16 }}><AlertCircle size={18} style={{ color: "#F87171", flexShrink: 0 }} /><span style={{ color: "#F87171", flex: 1, fontSize: "0.88rem" }}>{error}</span><button onClick={() => setError(null)} style={closeBtnStyle}><X size={14} /></button></div>}
            {success && <div style={{ ...alertStyle, borderLeftColor: "#10B981", marginBottom: 16 }}><CheckCircle2 size={18} style={{ color: "#10B981" }} /><span style={{ color: "#10B981", fontSize: "0.88rem" }}>{success}</span></div>}

            {/* Step Indicator */}
            <div style={{ ...cardStyle, display: "flex", gap: 4, marginBottom: 20, padding: "12px 16px" }}>
                {STEPS.map((s, i) => (
                    <button key={i} onClick={() => setStep(i + 1)} style={{ flex: 1, padding: "8px 8px", borderRadius: 8, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "0.8rem", fontWeight: 500, transition: "all 0.15s", background: step === i + 1 ? "#3B82F6" : step > i + 1 ? "rgba(16,185,129,0.1)" : "var(--assess-step-default-bg)", color: step === i + 1 ? "#fff" : step > i + 1 ? "#10B981" : "var(--assess-step-default-color)" }}>
                        {step > i + 1 ? <Check size={12} style={{ display: "inline", marginRight: 2 }} /> : null}{s}
                    </button>
                ))}
            </div>

            <div style={cardStyle}>
                {/* ══════════════ STEP 1: Details ══════════════ */}
                {step === 1 && (
                    <div style={{ display: "grid", gap: 16 }}>
                        <div><label style={labelStyle}>Title <span style={{ color: "#F87171" }}>*</span></label><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Data Structures Mid-Term" style={fieldStyle} /></div>
                        <div><label style={labelStyle}>Description</label><textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief description" rows={2} style={{ ...fieldStyle, resize: "vertical" }} /></div>

                        <div><label style={labelStyle}>Subject</label>
                            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}>
                                <option value="">— Select subject —</option>
                                {subjects.map((s) => <option key={s.id || s._id} value={s.id || s._id}>{s.display_name || s.name}</option>)}
                            </select>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                            <div><label style={labelStyle}><Calendar size={14} style={{ display: "inline", marginRight: 4 }} />Start Time</label><input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} style={fieldStyle} /></div>
                            <div><label style={labelStyle}><Calendar size={14} style={{ display: "inline", marginRight: 4 }} />End Time</label><input type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} style={fieldStyle} /></div>
                            <div><label style={labelStyle}><Clock size={14} style={{ display: "inline", marginRight: 4 }} />Duration (min)</label><input type="number" min={1} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} style={fieldStyle} /></div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                            <div><label style={labelStyle}>Questions per Student <span style={{ fontSize: "0.72rem", color: "var(--assess-text-faint)" }}>(blank = all)</span></label><input type="number" min={1} value={questionsPerStudent} onChange={(e) => setQuestionsPerStudent(e.target.value)} placeholder="e.g. 50" style={fieldStyle} /></div>
                            <div><label style={labelStyle}>Status</label><select value={statusChoice} onChange={(e) => setStatusChoice(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="draft">Draft</option><option value="scheduled">Scheduled</option></select></div>
                        </div>

                        <div style={{ borderTop: "1px solid var(--assess-border-light)", paddingTop: 16 }}>
                            <h4 style={{ fontSize: "0.85rem", fontWeight: 600, color: "#3B82F6", marginBottom: 12 }}>Settings</h4>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                {[
                                    ["Shuffle Questions", shuffleQuestions, setShuffleQuestions],
                                    ["Shuffle Options", shuffleOptions, setShuffleOptions],
                                    ["Open to All", isOpenToAll, setIsOpenToAll],
                                    ["Allow Back & Forth", allowBackAndForth, setAllowBackAndForth],
                                    ["Screen Recording", enableScreenRecording, setEnableScreenRecording],
                                    ["Video Recording", enableVideoRecording, setEnableVideoRecording],
                                    ["Audio Recording", enableAudioRecording, setEnableAudioRecording],
                                    ["Negative Marking", negativeMarkingEnabled, setNegativeMarkingEnabled],
                                ].map(([label, val, setter]) => (
                                    <label key={label} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                        <input type="checkbox" checked={val} onChange={(e) => setter(e.target.checked)} style={{ accentColor: "#3B82F6", width: 16, height: 16 }} />
                                        <span style={{ fontSize: "0.85rem", color: "var(--assess-text)" }}>{label}</span>
                                    </label>
                                ))}
                            </div>
                            {negativeMarkingEnabled && (
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
                                    <div><label style={labelStyle}>Type</label><select value={defaultNegativeType} onChange={(e) => setDefaultNegativeType(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="none">None</option><option value="fixed">Fixed</option><option value="percentage">Percentage</option></select></div>
                                    <div><label style={labelStyle}>Value</label><input type="number" step="0.01" min={0} value={defaultNegativeValue} onChange={(e) => setDefaultNegativeValue(Number(e.target.value))} style={fieldStyle} /></div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ══════════════ STEP 2: Sections ══════════════ */}
                {step === 2 && (
                    <div style={{ display: "grid", gap: 16 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div><h3 style={{ color: "var(--assess-text)", fontSize: "1rem", fontWeight: 600, margin: 0 }}>Sections</h3><p style={{ color: "var(--assess-text-muted)", fontSize: "0.82rem", margin: "4px 0 0" }}>At least 1 section required</p></div>
                            <button onClick={addSection} style={addBtnStyle}><Plus size={14} /> Add Section</button>
                        </div>
                        {sections.map((sec, si) => (
                            <div key={sec.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "14px 16px", background: "var(--assess-card-bg)", border: "1px solid var(--assess-border-light)", borderRadius: 10 }}>
                                <GripVertical size={16} style={{ color: "var(--assess-text-fainter)", flexShrink: 0 }} />
                                <div style={{ flex: 1, display: "grid", gridTemplateColumns: "2fr 1fr auto", gap: 10, alignItems: "center" }}>
                                    <input type="text" value={sec.title} onChange={(e) => updateSection(si, { title: e.target.value })} placeholder="Section title" style={{ ...fieldStyle, fontWeight: 600 }} />
                                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <input type="number" min={0} value={sec.section_time_limit || ""} onChange={(e) => updateSection(si, { section_time_limit: e.target.value ? Number(e.target.value) : null })} placeholder="Time" style={{ ...fieldStyle, width: 70 }} />
                                        <span style={{ fontSize: "0.75rem", color: "var(--assess-text-faint)" }}>min</span>
                                    </div>
                                    <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.78rem", color: "var(--assess-text-muted)", whiteSpace: "nowrap", cursor: "pointer" }}>
                                        <input type="checkbox" checked={sec.negative_marking_enabled} onChange={(e) => updateSection(si, { negative_marking_enabled: e.target.checked })} style={{ accentColor: "#3B82F6" }} />Neg. Marking
                                    </label>
                                </div>
                                {sections.length > 1 && <button onClick={() => removeSection(si)} style={{ ...iconActionStyle, color: "#F87171" }}><Trash2 size={16} /></button>}
                            </div>
                        ))}
                    </div>
                )}

                {/* ══════════════ STEP 3: Add Questions (4 Tabs) ══════════════ */}
                {step === 3 && (
                    <div style={{ display: "grid", gap: 16 }}>
                        <h3 style={{ color: "var(--assess-text)", fontSize: "1rem", fontWeight: 600, margin: 0 }}>Add Questions</h3>

                        {/* Tab bar */}
                        <div style={{ display: "flex", gap: 4, background: "var(--assess-card-bg)", borderRadius: 10, padding: 4, border: "1px solid var(--assess-border-light)" }}>
                            {Q_TABS.map((t) => {
                                const Icon = t.icon;
                                return (
                                    <button key={t.key} onClick={() => setActiveQTab(t.key)} style={{ flex: 1, padding: "10px 8px", borderRadius: 8, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "0.8rem", fontWeight: 500, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, background: activeQTab === t.key ? "#3B82F6" : "transparent", color: activeQTab === t.key ? "#fff" : "#94A3B8", transition: "all 0.15s" }}>
                                        <Icon size={14} /> {t.label}
                                    </button>
                                );
                            })}
                        </div>

                        {/* ── Tab A: From Batch ── */}
                        {activeQTab === "BATCH" && (
                            <div style={tabPanelStyle}>
                                <div style={{ display: "grid", gridTemplateColumns: "2fr 2fr 1fr", gap: 10 }}>
                                    <div><label style={labelStyle}>Batch</label><select value={batchSelBatch} onChange={(e) => { setBatchSelBatch(e.target.value); setBatchPreview(null); }} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">— Select batch —</option>{batches.map((b) => <option key={b.id || b._id} value={b.id || b._id}>{b.file_name || b.fileName} ({b.success_count || b.successCount || 0} Qs)</option>)}</select></div>
                                    <div><label style={labelStyle}>Section</label><select value={batchSelSection} onChange={(e) => setBatchSelSection(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">— Select section —</option>{sectionOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
                                    <div><label style={labelStyle}>Marks/Q</label><input type="number" min={0} step={0.5} value={batchSelMarks} onChange={(e) => setBatchSelMarks(e.target.value)} style={fieldStyle} /></div>
                                </div>
                                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                                    <button onClick={previewBatch} disabled={!batchSelBatch} style={{ ...addBtnStyle, opacity: batchSelBatch ? 1 : 0.4 }}><Eye size={14} /> Preview Batch Questions</button>
                                    <button onClick={addBatchGroup} disabled={!batchSelBatch || !batchSelSection} style={{ ...primaryBtnStyle, padding: "8px 16px", opacity: batchSelBatch && batchSelSection ? 1 : 0.4 }}><Plus size={14} /> Add All from Batch</button>
                                </div>
                                {batchPreviewLoading && <div style={{ textAlign: "center", padding: 20 }}><Loader2 size={18} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>}
                                {batchPreview && (
                                    <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--assess-border-light)", borderRadius: 8, marginTop: 8 }}>
                                        {batchPreview.map((q, i) => {
                                            const di = diffInfo(q.difficulty);
                                            return <div key={q.id || i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", borderBottom: "1px solid var(--assess-border-light)", fontSize: "0.82rem" }}><Check size={12} style={{ color: "#10B981" }} /><span style={{ flex: 1, color: "var(--assess-text)" }}>{q.title}</span><span style={{ ...badgeStyle, background: `${di.color}18`, color: di.color }}>{di.label}</span></div>;
                                        })}
                                        <div style={{ padding: "6px 12px", fontSize: "0.75rem", color: "var(--assess-text-faint)" }}>{batchPreview.length} questions total</div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ── Tab B: Hand-Pick (CUSTOM) ── */}
                        {activeQTab === "CUSTOM" && (
                            <div style={tabPanelStyle}>
                                {/* Search / filter */}
                                <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                                    <div style={{ position: "relative", flex: 1 }}>
                                        <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--assess-text-faint)" }} />
                                        <input type="text" value={bankSearch} onChange={(e) => { setBankSearch(e.target.value); setBankPage(1); }} onKeyDown={(e) => e.key === "Enter" && fetchBank()} placeholder="Search questions..." style={{ ...fieldStyle, paddingLeft: 32 }} />
                                    </div>
                                    <select value={bankDifficulty} onChange={(e) => { setBankDifficulty(e.target.value); setBankPage(1); }} style={{ ...fieldStyle, width: 110, cursor: "pointer" }}><option value="">All Diff.</option>{DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select>
                                    <select value={bankType} onChange={(e) => { setBankType(e.target.value); setBankPage(1); }} style={{ ...fieldStyle, width: 100, cursor: "pointer" }}><option value="mcq">MCQ</option><option value="coding">Coding</option><option value="">All</option></select>
                                </div>
                                {/* Results */}
                                <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid var(--assess-border-light)", borderRadius: 8 }}>
                                    {bankLoading ? (
                                        <div style={{ textAlign: "center", padding: 24 }}><Loader2 size={18} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>
                                    ) : bankQuestions.length === 0 ? (
                                        <div style={{ textAlign: "center", padding: 24, color: "var(--assess-text-muted)", fontSize: "0.85rem" }}>No questions found.</div>
                                    ) : bankQuestions.map((q) => {
                                        const qId = q.id || q._id;
                                        const sel = bankSelected.some((s) => s.id === qId);
                                        const di = diffInfo(q.difficulty);
                                        return (
                                            <label key={qId} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderBottom: "1px solid var(--assess-border-light)", cursor: "pointer", background: sel ? "rgba(59,130,246,0.06)" : "transparent" }}>
                                                <input type="checkbox" checked={sel} onChange={() => toggleBankQ(q)} style={{ accentColor: "#3B82F6", width: 16, height: 16, flexShrink: 0 }} />
                                                <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.82rem" }}>{q.title}</span>
                                                <span style={{ ...badgeStyle, background: `${di.color}18`, color: di.color }}>{di.label}</span>
                                                <span style={{ ...badgeStyle }}>{q.type || "mcq"}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                                {bankTotalPages > 1 && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "8px 0 0" }}><button disabled={bankPage <= 1} onClick={() => setBankPage((p) => p - 1)} style={{ ...pagBtnStyle, opacity: bankPage <= 1 ? 0.4 : 1 }}>Prev</button><span style={{ fontSize: "0.78rem", color: "var(--assess-text-muted)" }}>{bankPage} / {bankTotalPages}</span><button disabled={bankPage >= bankTotalPages} onClick={() => setBankPage((p) => p + 1)} style={{ ...pagBtnStyle, opacity: bankPage >= bankTotalPages ? 0.4 : 1 }}>Next</button></div>}
                                {/* Section + Marks + Add button */}
                                <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "end" }}>
                                    <div style={{ flex: 1 }}><label style={labelStyle}>Section</label><select value={customSection} onChange={(e) => setCustomSection(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">— Section —</option>{sectionOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
                                    <div style={{ width: 80 }}><label style={labelStyle}>Marks</label><input type="number" min={0} step={0.5} value={customMarks} onChange={(e) => setCustomMarks(e.target.value)} style={fieldStyle} /></div>
                                    <button onClick={addCustomGroup} disabled={bankSelected.length === 0} style={{ ...primaryBtnStyle, padding: "10px 16px", whiteSpace: "nowrap", opacity: bankSelected.length > 0 ? 1 : 0.4 }}><Plus size={14} /> Add Selected ({bankSelected.length})</button>
                                </div>
                            </div>
                        )}

                        {/* ── Tab C: Random Pick ── */}
                        {activeQTab === "RANDOM" && (
                            <div style={tabPanelStyle}>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                                    <div><label style={labelStyle}>Type</label><select value={randType} onChange={(e) => setRandType(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="mcq">MCQ</option><option value="coding">Coding</option></select></div>
                                    <div><label style={labelStyle}>Difficulty</label><select value={randDifficulty} onChange={(e) => setRandDifficulty(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">Any</option>{DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></div>
                                    <div><label style={labelStyle}>Subject</label><select value={randSubject} onChange={(e) => setRandSubject(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">Any subject</option>{subjects.map((s) => <option key={s.id || s._id} value={s.id || s._id}>{s.display_name || s.name}</option>)}</select></div>
                                </div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr", gap: 10, marginTop: 10 }}>
                                    <div><label style={labelStyle}>Count</label><input type="number" min={1} value={randCount} onChange={(e) => setRandCount(e.target.value)} style={fieldStyle} /></div>
                                    <div><label style={labelStyle}>Marks/Q</label><input type="number" min={0} step={0.5} value={randMarks} onChange={(e) => setRandMarks(e.target.value)} style={fieldStyle} /></div>
                                    <div><label style={labelStyle}>Section</label><select value={randSection} onChange={(e) => setRandSection(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">— Section —</option>{sectionOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
                                </div>
                                <button onClick={addRandomGroup} style={{ ...primaryBtnStyle, marginTop: 12, padding: "10px 20px" }}><Plus size={14} /> Add Random Questions</button>
                            </div>
                        )}

                        {/* ── Tab D: Upload CSV ── */}
                        {activeQTab === "UPLOAD" && (
                            <div style={tabPanelStyle}>
                                {/* File drop zone */}
                                <div onClick={() => fileInputRef.current?.click()} style={{ border: "2px dashed var(--assess-drop-border)", borderRadius: 10, padding: 24, textAlign: "center", cursor: "pointer", background: csvFile ? "rgba(16,185,129,0.05)" : "rgba(139,92,246,0.03)", transition: "all 0.15s" }}>
                                    <input ref={fileInputRef} type="file" accept=".csv" onChange={(e) => { setCsvFile(e.target.files[0]); setCsvResult(null); }} style={{ display: "none" }} />
                                    {csvFile ? (
                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                                            <FileText size={18} style={{ color: "#10B981" }} />
                                            <span style={{ color: "var(--assess-text)", fontWeight: 500 }}>{csvFile.name}</span>
                                            <button onClick={(e) => { e.stopPropagation(); setCsvFile(null); setCsvResult(null); }} style={{ ...closeBtnStyle, color: "#F87171" }}><X size={14} /></button>
                                        </div>
                                    ) : (
                                        <><Upload size={24} style={{ color: "#8B5CF6", marginBottom: 6 }} /><p style={{ color: "var(--assess-text-muted)", fontSize: "0.85rem", margin: 0 }}>Drop CSV here or <span style={{ color: "#8B5CF6", fontWeight: 600 }}>Browse</span></p></>
                                    )}
                                </div>
                                <div style={{ fontSize: "0.75rem", color: "var(--assess-text-faint)", marginTop: 6 }}><a href="#" onClick={async (e) => { e.preventDefault(); try { const { getToken, getOrgConfig } = await import("@/lib/localStorageUtils"); const { getRuntimeConfig } = await import("@/lib/runtimeConfig"); const hdrs = {}; const token = getToken(); if (token) hdrs["Authorization"] = `Bearer ${token}`; try { const orgConfig = getOrgConfig(); if (orgConfig) { const oid = orgConfig.id || orgConfig.org_id || orgConfig.orgId; if (oid) hdrs["X-Org-Id"] = oid; const slug = orgConfig.slug || orgConfig.org_slug; if (slug) hdrs["x-org-slug"] = slug; } } catch {} if (!hdrs["x-org-slug"]) { const t = getRuntimeConfig().tenant; if (t) hdrs["x-org-slug"] = t; } if (!hdrs["x-org-slug"]) { try { const s = sessionStorage.getItem("org_config"); if (s) { const o = JSON.parse(s); const sl = o?.slug || o?.org_slug; if (sl) hdrs["x-org-slug"] = sl; if (!hdrs["X-Org-Id"]) { const oid = o?.id || o?.org_id || o?.orgId; if (oid) hdrs["X-Org-Id"] = oid; } } } catch {} } const res = await fetch(getQuestionBulkUploadSampleURL(), { headers: hdrs }); if (!res.ok) { setError("Failed to download sample CSV"); return; } const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "sample_questions.csv"; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); } catch { setError("Failed to download sample CSV"); } }} style={{ color: "#3B82F6", cursor: "pointer" }}>↓ Download sample CSV</a></div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 10 }}>
                                    <div><label style={labelStyle}>Subject</label><select value={csvSubject} onChange={(e) => setCsvSubject(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">— Optional —</option>{subjects.map((s) => <option key={s.id || s._id} value={s.id || s._id}>{s.display_name || s.name}</option>)}</select></div>
                                    <div><label style={labelStyle}>Section</label><select value={csvSection} onChange={(e) => setCsvSection(e.target.value)} style={{ ...fieldStyle, cursor: "pointer" }}><option value="">— Section —</option>{sectionOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
                                    <div><label style={labelStyle}>Marks/Q</label><input type="number" min={0} step={0.5} value={csvMarks} onChange={(e) => setCsvMarks(e.target.value)} style={fieldStyle} /></div>
                                </div>
                                <button onClick={handleCsvUpload} disabled={!csvFile || !csvSection || csvUploading} style={{ ...primaryBtnStyle, marginTop: 12, padding: "10px 20px", opacity: csvFile && csvSection ? 1 : 0.4 }}>
                                    {csvUploading ? <><Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> Uploading…</> : <><Upload size={14} /> Upload & Add to Assessment</>}
                                </button>
                                {csvResult && (
                                    <div style={{ marginTop: 12, padding: 12, background: "rgba(16,185,129,0.05)", border: "1px solid rgba(16,185,129,0.15)", borderRadius: 8 }}>
                                        <p style={{ color: "#10B981", fontSize: "0.88rem", fontWeight: 600, margin: 0 }}>✓ {csvResult.summary.success || 0} questions added{csvResult.summary.failed ? `, ${csvResult.summary.failed} failed` : ""}</p>
                                        {csvResult.summary.failed > 0 && csvResult.results && (
                                            <details style={{ marginTop: 6 }}><summary style={{ color: "#F87171", fontSize: "0.78rem", cursor: "pointer" }}>View failed rows</summary>
                                                <div style={{ maxHeight: 120, overflowY: "auto", marginTop: 4 }}>
                                                    {csvResult.results.filter((r) => r.status === "failed").map((r, i) => <p key={i} style={{ color: "#F87171", fontSize: "0.75rem", margin: "2px 0" }}>Row {r.row}: {r.error}</p>)}
                                                </div>
                                            </details>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ── Added Question Groups Summary ── */}
                        {questionGroups.length > 0 && (
                            <div style={{ borderTop: "1px solid var(--assess-border-light)", paddingTop: 12 }}>
                                <h4 style={{ color: "var(--assess-text-muted)", fontSize: "0.82rem", fontWeight: 500, marginBottom: 8 }}>Added Question Groups ({questionGroups.length})</h4>
                                {questionGroups.map((g, i) => (
                                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", background: "rgba(16,185,129,0.05)", border: "1px solid rgba(16,185,129,0.1)", borderRadius: 8, marginBottom: 4, fontSize: "0.82rem" }}>
                                        <span style={{ ...badgeStyle, background: g.selection_mode === "BATCH" ? "rgba(139,92,246,0.1)" : g.selection_mode === "CUSTOM" ? "rgba(59,130,246,0.1)" : "rgba(245,158,11,0.1)", color: g.selection_mode === "BATCH" ? "#A78BFA" : g.selection_mode === "CUSTOM" ? "#3B82F6" : "#F59E0B" }}>{g.selection_mode}</span>
                                        <span style={{ flex: 1, color: "var(--assess-text)" }}>{g._label || g.section_ref}</span>
                                        <span style={{ color: "var(--assess-text-faint)", fontSize: "0.75rem" }}>→ {g.section_ref}</span>
                                        <span style={{ color: "var(--assess-text-faint)", fontSize: "0.75rem" }}>{g.marks} marks</span>
                                        <button onClick={() => removeGroup(i)} style={{ ...iconActionStyle, color: "#F87171", padding: 2 }}><Trash2 size={14} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ══════════════ STEP 4: Assign Students ══════════════ */}
                {step === 4 && (
                    <div style={{ display: "grid", gap: 16 }}>
                        <h3 style={{ color: "var(--assess-text)", fontSize: "1rem", fontWeight: 600, margin: 0 }}>Assign Students <span style={{ fontSize: "0.78rem", color: "var(--assess-text-faint)", fontWeight: 400 }}>(optional)</span></h3>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                            {/* By Class */}
                            <div style={{ background: "var(--assess-card-bg)", border: "1px solid var(--assess-border-light)", borderRadius: 10, padding: 14 }}>
                                <h4 style={{ fontSize: "0.88rem", fontWeight: 600, color: "var(--assess-text)", margin: "0 0 10px", display: "flex", alignItems: "center", gap: 6 }}><Users size={16} /> By Class</h4>
                                {classes.length === 0 ? (
                                    <p style={{ color: "var(--assess-text-muted)", fontSize: "0.82rem", textAlign: "center", padding: 16 }}>No classes found.</p>
                                ) : (
                                    <div style={{ maxHeight: 280, overflowY: "auto" }}>
                                        {classes.map((cls) => {
                                            const cid = cls.id || cls._id;
                                            const sel = selectedClassIds.includes(cid);
                                            return (
                                                <label key={cid} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, cursor: "pointer", marginBottom: 2, background: sel ? "rgba(59,130,246,0.06)" : "transparent" }}>
                                                    <input type="checkbox" checked={sel} onChange={() => toggleClass(cid)} style={{ accentColor: "#3B82F6", width: 16, height: 16, flexShrink: 0 }} />
                                                    <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.85rem", fontWeight: 500 }}>{cls.className || cls.class_name || cls.name}</span>
                                                    <span style={{ color: "var(--assess-text-faint)", fontSize: "0.72rem" }}>{cls.totalStudents || cls.total_students || 0}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                                {selectedClassIds.length > 0 && <p style={{ color: "#10B981", fontSize: "0.78rem", margin: "8px 0 0" }}>✓ {selectedClassIds.length} class(es)</p>}
                            </div>

                            {/* Individual */}
                            <div style={{ background: "var(--assess-card-bg)", border: "1px solid var(--assess-border-light)", borderRadius: 10, padding: 14 }}>
                                <h4 style={{ fontSize: "0.88rem", fontWeight: 600, color: "var(--assess-text)", margin: "0 0 10px", display: "flex", alignItems: "center", gap: 6 }}><Mail size={16} /> Individual</h4>
                                <select value={invSelectedClass} onChange={(e) => { setInvSelectedClass(e.target.value); setInvSelectedStudents([]); }} style={{ ...fieldStyle, cursor: "pointer", marginBottom: 8, fontSize: "0.82rem" }}>
                                    <option value="">Pick class to browse students…</option>
                                    {classes.map((c) => <option key={c.id || c._id} value={c.id || c._id}>{c.className || c.class_name || c.name}</option>)}
                                </select>
                                {invLoadingStudents ? (
                                    <div style={{ textAlign: "center", padding: 16 }}><Loader2 size={16} style={{ color: "#3B82F6", animation: "spin 1s linear infinite" }} /></div>
                                ) : invClassStudents.length > 0 ? (
                                    <>
                                        <div style={{ position: "relative", marginBottom: 6 }}>
                                            <Search size={13} style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", color: "var(--assess-text-faint)" }} />
                                            <input type="text" value={invStudentSearch} onChange={(e) => setInvStudentSearch(e.target.value)} placeholder="Filter students..." style={{ ...fieldStyle, paddingLeft: 28, padding: "6px 8px 6px 28px", fontSize: "0.78rem" }} />
                                        </div>
                                        <div style={{ maxHeight: 200, overflowY: "auto" }}>
                                            {invClassStudents.filter((s) => {
                                                if (!invStudentSearch) return true;
                                                const q = invStudentSearch.toLowerCase();
                                                return (s.fullName || s.full_name || s.name || "").toLowerCase().includes(q) || (s.email || "").toLowerCase().includes(q);
                                            }).map((s) => {
                                                const sid = s.id || s.user_id || s._id;
                                                const sel = invSelectedStudents.some((x) => x.user_id === sid);
                                                return (
                                                    <label key={sid} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", cursor: "pointer", borderRadius: 6, background: sel ? "rgba(59,130,246,0.06)" : "transparent", marginBottom: 1 }}>
                                                        <input type="checkbox" checked={sel} onChange={() => toggleInvStudent(sid)} style={{ accentColor: "#3B82F6", flexShrink: 0 }} />
                                                        <span style={{ flex: 1, color: "var(--assess-text)", fontSize: "0.8rem" }}>{s.fullName || s.full_name || s.name}</span>
                                                        <span style={{ color: "var(--assess-text-faint)", fontSize: "0.7rem" }}>{s.email}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </>
                                ) : invSelectedClass ? <p style={{ color: "var(--assess-text-faint)", fontSize: "0.82rem", textAlign: "center", padding: 16 }}>No students in this class.</p> : <p style={{ color: "var(--assess-text-fainter)", fontSize: "0.82rem", textAlign: "center", padding: 16 }}>Select a class above to browse students</p>}
                                {invSelectedStudents.length > 0 && <p style={{ color: "#10B981", fontSize: "0.78rem", margin: "8px 0 0" }}>✓ {invSelectedStudents.length} student(s)</p>}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ── Nav / Submit ── */}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20 }}>
                <button onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1} style={{ ...navBtnStyle, opacity: step === 1 ? 0.4 : 1 }}><ArrowLeft size={16} /> Previous</button>
                {step < STEPS.length ? (
                    <button onClick={() => setStep((s) => s + 1)} style={primaryBtnStyle}>Next <ArrowRight size={16} /></button>
                ) : (
                    <button onClick={handleSubmit} disabled={submitting} style={{ ...primaryBtnStyle, gap: 6 }}>
                        {submitting ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Check size={16} />}
                        {submitting ? (isEdit ? "Updating…" : "Creating…") : (isEdit ? "Update Assessment" : "Create Assessment")}
                    </button>
                )}
            </div>
        </div>
    );
}

// ── Styles ── (use CSS custom properties for theme support)
const cardStyle = { background: "var(--assess-card-bg)", border: "1px solid var(--assess-border)", borderRadius: 12, padding: "20px 24px" };
const fieldStyle = { width: "100%", padding: "10px 14px", background: "var(--assess-field-bg)", border: "1px solid var(--assess-border)", borderRadius: 8, color: "var(--assess-text)", fontSize: "0.88rem", outline: "none", fontFamily: "inherit" };
const labelStyle = { display: "block", fontSize: "0.82rem", fontWeight: 500, color: "var(--assess-text-muted)", marginBottom: 6 };
const alertStyle = { display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: "var(--assess-card-bg)", border: "1px solid var(--assess-border)", borderLeft: "3px solid", borderRadius: 8 };
const primaryBtnStyle = { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", background: "#3B82F6", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontSize: "0.88rem", fontWeight: 600, fontFamily: "inherit" };
const navBtnStyle = { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", background: "var(--assess-nav-bg)", border: "1px solid var(--assess-border)", borderRadius: 8, color: "var(--assess-text-dim)", cursor: "pointer", fontSize: "0.88rem", fontFamily: "inherit" };
const addBtnStyle = { display: "inline-flex", alignItems: "center", gap: 5, padding: "7px 14px", background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)", borderRadius: 8, cursor: "pointer", fontSize: "0.82rem", fontWeight: 500, fontFamily: "inherit" };
const closeBtnStyle = { background: "none", border: "none", color: "var(--assess-text-muted)", cursor: "pointer", padding: 4 };
const iconActionStyle = { background: "none", border: "none", color: "var(--assess-text-muted)", cursor: "pointer", padding: 6, borderRadius: 6 };
const backBtnStyle = { display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", color: "var(--assess-text-muted)", cursor: "pointer", fontSize: "0.85rem", padding: 0, fontFamily: "inherit" };
const badgeStyle = { padding: "3px 10px", borderRadius: 100, fontSize: "0.72rem", fontWeight: 500, background: "var(--assess-badge-bg)", color: "var(--assess-text-muted)" };
const tabPanelStyle = { background: "var(--assess-card-bg)", border: "1px solid var(--assess-border)", borderRadius: 10, padding: 16 };
const pagBtnStyle = { padding: "5px 12px", background: "var(--assess-nav-bg)", border: "1px solid var(--assess-border)", borderRadius: 6, color: "var(--assess-text-dim)", cursor: "pointer", fontSize: "0.78rem", fontFamily: "inherit" };
