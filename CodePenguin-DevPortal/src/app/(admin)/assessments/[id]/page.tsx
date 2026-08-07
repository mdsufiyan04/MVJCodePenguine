"use client"
import { useEffect, useState, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import {
    ArrowLeft,
    Calendar,
    Clock,
    Users,
    FileText,
    CheckCircle,
    Layers,
    BookOpen,
    Edit3,
    UserPlus,
    X,
    Trash2,
    Plus,
    Search,
    AlertTriangle,
} from "lucide-react"
import { AssessmentStatus, STATUS_COLORS, OrgQuestionType, Difficulty, QUESTION_TYPE_LABELS, DIFFICULTY_LABELS } from "@/lib/types"
import { FormField, TextInput, TextArea, SelectInput } from "@/components/ui/FormField"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyObj = any

export default function AssessmentDetailPage() {
    const params = useParams()
    const router = useRouter()
    const [assessment, setAssessment] = useState<AnyObj>(null)
    const [loading, setLoading] = useState(true)


    // Delete
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
    const [deleting, setDeleting] = useState(false)

    // Section CRUD
    const [showSectionModal, setShowSectionModal] = useState(false)
    const [editingSection, setEditingSection] = useState<AnyObj>(null)
    const [sectionForm, setSectionForm] = useState({ title: "", description: "", sectionTimeLimit: "" as number | "" })
    const [savingSection, setSavingSection] = useState(false)
    const [deletingSectionId, setDeletingSectionId] = useState<string | null>(null)

    // Question Management
    const [showAddQuestionModal, setShowAddQuestionModal] = useState(false)
    const [questionMode, setQuestionMode] = useState<"CUSTOM" | "search">("search")
    const [questionSearch, setQuestionSearch] = useState("")
    const [questionSearchResults, setQuestionSearchResults] = useState<AnyObj[]>([])
    const [searchingQuestions, setSearchingQuestions] = useState(false)
    const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set())
    const [addingQuestions, setAddingQuestions] = useState(false)
    const [questionSectionId, setQuestionSectionId] = useState("")
    const [questionMarks, setQuestionMarks] = useState<number>(1)
    const [removingQuestionId, setRemovingQuestionId] = useState<string | null>(null)

    // Invitees
    const [inviteEmail, setInviteEmail] = useState("")
    const [inviteName, setInviteName] = useState("")
    const [inviting, setInviting] = useState(false)
    const [removingInviteeId, setRemovingInviteeId] = useState<string | null>(null)

    const toLocalInput = (iso: string | null) => {
        if (!iso) return ""
        const d = new Date(iso)
        const pad = (n: number) => n.toString().padStart(2, "0")
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    }

    // ─── Fetch Assessment ─────────────────────────────────────
    const fetchAssessment = useCallback(async () => {
        try {
            setLoading(true)
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${params.id}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                setAssessment(data.assessment || data.data || data)
            } else if (res.status === 404) {
                toast.error("Assessment not found")
                router.push("/assessments")
            } else {
                toast.error("Failed to load assessment")
            }
        } catch {
            toast.error("Network error")
        } finally {
            setLoading(false)
        }
    }, [params.id, router])

    useEffect(() => {
        if (params.id) fetchAssessment()
    }, [fetchAssessment, params.id])



    // ─── Publish / Archive ────────────────────────────────────
    const handleUpdateStatus = async (action: "publish" | "archive" | "restore") => {
        if (!assessment) return
        try {
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}/${action}`, {
                method: "PATCH", headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const labels = { publish: "published", archive: "archived", restore: "restored to draft" }
                toast.success(`Assessment ${labels[action]} successfully`)
                fetchAssessment()
            } else {
                const data = await res.json()
                toast.error(data.message || `Failed to ${action} assessment`)
            }
        } catch {
            toast.error(`Error trying to ${action} assessment`)
        }
    }

    // ─── Delete Assessment ────────────────────────────────────
    const handleDelete = async () => {
        if (!assessment) return
        setDeleting(true)
        try {
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}`, {
                method: "DELETE", headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Assessment deleted!")
                router.push("/assessments")
            } else {
                const data = await res.json()
                toast.error(data.message || "Failed to delete assessment")
            }
        } catch {
            toast.error("Error deleting assessment")
        } finally {
            setDeleting(false)
        }
    }


    // ─── Section CRUD ─────────────────────────────────────────
    const openAddSection = () => {
        setEditingSection(null)
        setSectionForm({ title: "", description: "", sectionTimeLimit: "" })
        setShowSectionModal(true)
    }

    const openEditSection = (sec: AnyObj) => {
        setEditingSection(sec)
        setSectionForm({
            title: sec.title || "",
            description: sec.description || "",
            sectionTimeLimit: sec.section_time_limit || "",
        })
        setShowSectionModal(true)
    }

    const handleSaveSection = async () => {
        if (!assessment) return
        if (!sectionForm.title.trim()) { toast.error("Section title is required"); return }
        setSavingSection(true)
        try {
            const token = getToken()
            const isEditing = !!editingSection?.id
            const url = isEditing
                ? `${ADMIN_BASE_URL}/assessments/${assessment.id}/sections/${editingSection.id}`
                : `${ADMIN_BASE_URL}/assessments/${assessment.id}/sections`

            const payload = {
                title: sectionForm.title,
                description: sectionForm.description || undefined,
                sectionTimeLimit: sectionForm.sectionTimeLimit || undefined,
                displayOrder: isEditing ? editingSection.display_order : (assessment.sections?.length || 0) + 1,
            }

            const res = await fetch(url, {
                method: isEditing ? "PUT" : "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(payload),
            })
            if (res.ok) {
                toast.success(isEditing ? "Section updated!" : "Section added!")
                setShowSectionModal(false)
                fetchAssessment()
            } else {
                const data = await res.json()
                toast.error(data.message || "Failed to save section")
            }
        } catch {
            toast.error("Error saving section")
        } finally {
            setSavingSection(false)
        }
    }

    const handleDeleteSection = async (sectionId: string) => {
        if (!assessment) return
        setDeletingSectionId(sectionId)
        try {
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}/sections/${sectionId}`, {
                method: "DELETE", headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Section deleted!")
                fetchAssessment()
            } else {
                const data = await res.json()
                toast.error(data.message || "Failed to delete section")
            }
        } catch {
            toast.error("Error deleting section")
        } finally {
            setDeletingSectionId(null)
        }
    }

    // ─── Question Management ──────────────────────────────────
    const openAddQuestions = () => {
        setQuestionMode("search")
        setQuestionSearch("")
        setQuestionSearchResults([])
        setSelectedQuestionIds(new Set())
        setQuestionSectionId(assessment?.sections?.[0]?.id || "")
        setQuestionMarks(1)
        setShowAddQuestionModal(true)
        // Auto-load all questions on open
        fetchBankQuestions("")
    }

    const fetchBankQuestions = async (search: string) => {
        setSearchingQuestions(true)
        try {
            const token = getToken()
            const params = new URLSearchParams({ limit: "50" })
            if (search.trim()) params.set("search", search)
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank?${params}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                setQuestionSearchResults(data.data || data.questions || [])
            } else {
                toast.error("Failed to load questions")
            }
        } catch {
            toast.error("Error loading questions")
        } finally {
            setSearchingQuestions(false)
        }
    }

    const searchQuestions = async () => {
        fetchBankQuestions(questionSearch)
    }

    const toggleQuestionSelection = (id: string) => {
        setSelectedQuestionIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const handleAddQuestions = async () => {
        if (!assessment || selectedQuestionIds.size === 0) {
            toast.error("Select at least one question")
            return
        }
        setAddingQuestions(true)
        try {
            const token = getToken()
            const payload = {
                questions: Array.from(selectedQuestionIds).map(qId => ({
                    questionId: qId,
                    sectionId: questionSectionId || undefined,
                    marks: questionMarks,
                })),
            }
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}/questions`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(payload),
            })
            if (res.ok) {
                toast.success(`Added ${selectedQuestionIds.size} question(s)!`)
                setShowAddQuestionModal(false)
                fetchAssessment()
            } else {
                const data = await res.json()
                toast.error(data.message || "Failed to add questions")
            }
        } catch {
            toast.error("Error adding questions")
        } finally {
            setAddingQuestions(false)
        }
    }

    const handleRemoveQuestion = async (questionId: string) => {
        if (!assessment) return
        setRemovingQuestionId(questionId)
        try {
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}/questions/${questionId}`, {
                method: "DELETE", headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Question removed!")
                fetchAssessment()
            } else {
                const data = await res.json()
                toast.error(data.message || "Failed to remove question")
            }
        } catch {
            toast.error("Error removing question")
        } finally {
            setRemovingQuestionId(null)
        }
    }

    // ─── Invitee Management ───────────────────────────────────
    const handleAddInvitee = async () => {
        if (!assessment) return
        if (!inviteEmail.trim()) { toast.error("Email is required"); return }
        setInviting(true)
        try {
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}/invite`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    invitees: [{ email: inviteEmail, fullName: inviteName || undefined }]
                }),
            })
            const data = await res.json()
            if (res.ok) {
                toast.success(data.message || "Invitee added")
                setInviteEmail(""); setInviteName("")
                fetchAssessment()
            } else {
                toast.error(data.message || "Failed to add invitee")
            }
        } catch {
            toast.error("Error adding invitee")
        } finally {
            setInviting(false)
        }
    }

    const handleRemoveInvitee = async (userId: string) => {
        if (!assessment) return
        setRemovingInviteeId(userId)
        try {
            const token = getToken()
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${assessment.id}/invitees/${userId}`, {
                method: "DELETE", headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Invitee removed!")
                fetchAssessment()
            } else {
                const data = await res.json()
                toast.error(data.message || "Failed to remove invitee")
            }
        } catch {
            toast.error("Error removing invitee")
        } finally {
            setRemovingInviteeId(null)
        }
    }

    const formatDate = (d: string | null) => {
        if (!d) return "—"
        return new Date(d).toLocaleDateString("en-US", {
            year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
        })
    }

    // ─── Loading / Not Found ──────────────────────────────────
    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-accent)]" />
            </div>
        )
    }

    if (!assessment) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <p className="text-[var(--color-text-secondary)]">Assessment not found</p>
                <Button onClick={() => router.push("/assessments")}>
                    <ArrowLeft className="w-4 h-4 mr-2" /> Back to Assessments
                </Button>
            </div>
        )
    }

    // ─── RENDER ───────────────────────────────────────────────
    return (
        <div className="space-y-6 max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="neutral" size="sm" onClick={() => router.push("/assessments")}>
                        <ArrowLeft className="w-4 h-4 mr-1" /> Back
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold text-[var(--color-heading)]">{assessment.title}</h1>
                        {assessment.description && (
                            <p className="text-sm text-[var(--color-text-secondary)] mt-1">{assessment.description}</p>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium capitalize ${STATUS_COLORS[assessment.status as AssessmentStatus] || ""}`}>
                        {assessment.status}
                    </span>
                    {assessment.status === "draft" && (
                        <>
                            <Button size="sm" onClick={() => handleUpdateStatus("publish")}>Publish</Button>
                            <Button size="sm" variant="danger" onClick={() => setShowDeleteConfirm(true)}>
                                <Trash2 className="w-4 h-4 mr-1" /> Delete
                            </Button>
                        </>
                    )}
                    {(assessment.status === "active" || assessment.status === "scheduled") && (
                        <Button size="sm" variant="danger" onClick={() => handleUpdateStatus("archive")}>Archive</Button>
                    )}
                    {assessment.status === "archived" && (
                        <Button size="sm" onClick={() => handleUpdateStatus("restore")}>Restore to Draft</Button>
                    )}
                </div>
            </div>

            {/* Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <InfoCard icon={<Calendar className="w-5 h-5 text-blue-400" />} label="Start Time" value={formatDate(assessment.start_time)} />
                <InfoCard icon={<Calendar className="w-5 h-5 text-red-400" />} label="End Time" value={formatDate(assessment.end_time)} />
                <InfoCard icon={<Clock className="w-5 h-5 text-yellow-400" />} label="Duration" value={assessment.duration_minutes ? `${assessment.duration_minutes} min` : "—"} />
                <InfoCard icon={<BookOpen className="w-5 h-5 text-purple-400" />} label="Subject" value={assessment.subject_name || "—"} />
            </div>

            {/* Settings */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-[var(--color-heading)] flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-[var(--color-accent)]" /> Settings
                    </h2>
                    <Button size="sm" variant="neutral" onClick={() => router.push(`/assessments/create?edit=${assessment.id}`)}>
                        <Edit3 className="w-4 h-4 mr-2" /> Edit Details
                    </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                    <SettingItem label="Shuffle Questions" value={assessment.shuffle_questions} />
                    <SettingItem label="Shuffle Options" value={assessment.shuffle_options} />
                    <SettingItem label="Allow Back & Forth" value={assessment.allow_back_and_forth} />
                    <SettingItem label="Open to All" value={assessment.is_open_to_all} />
                    <SettingItem label="Screen Recording" value={assessment.enable_screen_recording} />
                    <SettingItem label="Video Recording" value={assessment.enable_video_recording} />
                    <SettingItem label="Audio Recording" value={assessment.enable_audio_recording} />
                    <SettingItem label="Negative Marking" value={assessment.negative_marking_enabled} />
                </div>
            </section>

            {/* Sections */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-[var(--color-heading)] flex items-center gap-2">
                        <Layers className="w-5 h-5 text-[var(--color-accent)]" /> Sections ({assessment.sections?.length || 0})
                    </h2>
                    <Button size="sm" variant="neutral" onClick={openAddSection}>
                        <Plus className="w-4 h-4 mr-1" /> Add Section
                    </Button>
                </div>
                {assessment.sections && assessment.sections.length > 0 ? (
                    <div className="space-y-3">
                        {assessment.sections.map((sec: AnyObj, i: number) => (
                            <div key={sec.id} className="flex items-center justify-between p-3 bg-[var(--color-bg)] rounded-lg border border-[var(--color-border)] group">
                                <div>
                                    <span className="text-xs font-medium text-[var(--color-text-secondary)] mr-2">#{i + 1}</span>
                                    <span className="font-medium text-[var(--color-heading)]">{sec.title}</span>
                                    {sec.description && (
                                        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 ml-5">{sec.description}</p>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    {sec.section_time_limit && (
                                        <span className="text-xs text-[var(--color-text-secondary)] flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5" /> {sec.section_time_limit} min
                                        </span>
                                    )}
                                    <Button size="sm" variant="neutral" onClick={() => openEditSection(sec)} className="h-7 text-xs opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Edit3 className="w-3 h-3 mr-1" /> Edit
                                    </Button>
                                    <button
                                        onClick={() => handleDeleteSection(sec.id)}
                                        disabled={deletingSectionId === sec.id}
                                        className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-[var(--color-text-secondary)] text-center py-4">No sections yet. Add a section to organize your questions.</p>
                )}
            </section>

            {/* Questions */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-[var(--color-heading)] flex items-center gap-2">
                        <FileText className="w-5 h-5 text-[var(--color-accent)]" /> Questions ({assessment.questions?.length || 0})
                    </h2>
                    <Button size="sm" variant="neutral" onClick={openAddQuestions}>
                        <Plus className="w-4 h-4 mr-1" /> Add Questions
                    </Button>
                </div>
                {assessment.questions && assessment.questions.length > 0 ? (
                    <div className="space-y-2">
                        {assessment.questions.map((q: AnyObj, i: number) => (
                            <div key={q.id} className="flex items-center justify-between p-3 bg-[var(--color-bg)] rounded-lg border border-[var(--color-border)] group">
                                <div className="flex items-center gap-3">
                                    <span className="text-xs font-mono text-[var(--color-text-secondary)] w-6">{i + 1}.</span>
                                    <div>
                                        <p className="font-medium text-[var(--color-heading)] text-sm">{q.title}</p>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-xs px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 capitalize">{q.type?.replace("_", " ")}</span>
                                            <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 capitalize">{q.difficulty}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    {q.marks && (
                                        <span className="text-sm font-medium text-[var(--color-text-secondary)]">{q.marks} marks</span>
                                    )}
                                    <button
                                        onClick={() => handleRemoveQuestion(q.id)}
                                        disabled={removingQuestionId === q.id}
                                        className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-[var(--color-text-secondary)] text-center py-4">No questions yet. Add questions from the question bank.</p>
                )}
            </section>

            {/* Invitees */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                    <h2 className="text-lg font-semibold text-[var(--color-heading)] flex items-center gap-2">
                        <Users className="w-5 h-5 text-[var(--color-accent)]" /> Invitees ({assessment.invitees?.length || 0})
                    </h2>
                    {assessment.is_open_to_all ? (
                        <span className="text-sm px-3 py-1 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)]">Open to all</span>
                    ) : (
                        <div className="flex items-end gap-2 max-w-md w-full sm:w-auto">
                            <TextInput placeholder="Email" value={inviteEmail}
                                onChange={(e) => setInviteEmail(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddInvitee() } }}
                                className="!py-1.5 !text-sm flex-1"
                            />
                            <TextInput placeholder="Name (opt)" value={inviteName}
                                onChange={(e) => setInviteName(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddInvitee() } }}
                                className="!py-1.5 !text-sm flex-1"
                            />
                            <Button size="sm" onClick={handleAddInvitee} disabled={!inviteEmail.trim() || inviting}>
                                <UserPlus className="w-4 h-4" />
                            </Button>
                        </div>
                    )}
                </div>

                {assessment.invitees && assessment.invitees.length > 0 ? (
                    <div className="space-y-2">
                        {assessment.invitees.map((inv: AnyObj) => (
                            <div key={inv.user_id} className="flex items-center justify-between p-3 bg-[var(--color-bg)] rounded-lg border border-[var(--color-border)] group">
                                <div>
                                    <p className="font-medium text-[var(--color-heading)] text-sm">{inv.full_name || inv.email || "Unknown"}</p>
                                    {inv.email && inv.full_name && (
                                        <p className="text-xs text-[var(--color-text-secondary)]">{inv.email}</p>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs px-2 py-1 rounded-full bg-green-500/10 text-green-400 capitalize">{inv.status}</span>
                                    <button
                                        onClick={() => handleRemoveInvitee(inv.user_id)}
                                        disabled={removingInviteeId === inv.user_id}
                                        className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : null}
            </section>

            {/* ═══ MODALS ═══════════════════════════════════════════ */}

            {/* Delete Confirmation */}
            <Modal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="Delete Assessment" className="max-w-sm">
                <div className="space-y-4">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                        <p className="text-sm text-[var(--color-body)]">
                            Are you sure you want to delete <span className="font-semibold text-[var(--color-heading)]">{assessment.title}</span>? This action cannot be undone.
                        </p>
                    </div>
                    <div className="flex justify-end gap-3">
                        <Button variant="neutral" onClick={() => setShowDeleteConfirm(false)}>Cancel</Button>
                        <Button variant="danger" onClick={handleDelete} disabled={deleting}>
                            {deleting ? "Deleting..." : "Delete Assessment"}
                        </Button>
                    </div>
                </div>
            </Modal>



            {/* Section Add/Edit Modal */}
            <Modal isOpen={showSectionModal} onClose={() => setShowSectionModal(false)} title={editingSection ? "Edit Section" : "Add Section"} className="max-w-md">
                <div className="space-y-4">
                    <FormField label="Section Title" required>
                        <TextInput value={sectionForm.title} onChange={(e) => setSectionForm(prev => ({ ...prev, title: e.target.value }))} placeholder="e.g. Section A — MCQs" autoFocus />
                    </FormField>
                    <FormField label="Description">
                        <TextArea value={sectionForm.description} onChange={(e) => setSectionForm(prev => ({ ...prev, description: e.target.value }))} placeholder="Answer all questions" rows={2} />
                    </FormField>
                    <FormField label="Time Limit (minutes)">
                        <TextInput type="number" min={1} value={sectionForm.sectionTimeLimit}
                            onChange={(e) => setSectionForm(prev => ({ ...prev, sectionTimeLimit: e.target.value ? Number(e.target.value) : "" }))} placeholder="e.g. 30" />
                    </FormField>
                    <div className="flex justify-end gap-3 pt-3 border-t border-[var(--color-glass-border)]">
                        <Button variant="neutral" onClick={() => setShowSectionModal(false)}>Cancel</Button>
                        <Button onClick={handleSaveSection} disabled={savingSection}>
                            {savingSection ? "Saving..." : editingSection ? "Update Section" : "Add Section"}
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Add Questions Modal */}
            <Modal isOpen={showAddQuestionModal} onClose={() => setShowAddQuestionModal(false)} title="Add Questions from Bank">
                <div className="space-y-4">
                    {/* Search bar */}
                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
                            <TextInput
                                value={questionSearch}
                                onChange={(e) => setQuestionSearch(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); searchQuestions() } }}
                                placeholder="Search questions by title..."
                                className="pl-9"
                                autoFocus
                            />
                        </div>
                        <Button onClick={searchQuestions} disabled={searchingQuestions}>
                            {searchingQuestions ? "..." : "Search"}
                        </Button>
                    </div>

                    {/* Config */}
                    <div className="grid grid-cols-2 gap-3">
                        {assessment.sections && assessment.sections.length > 0 && (
                            <FormField label="Add to Section">
                                <SelectInput value={questionSectionId}
                                    onChange={(e) => setQuestionSectionId(e.target.value)}
                                    options={[{ value: "", label: "Default" }, ...assessment.sections.map((s: AnyObj) => ({ value: s.id, label: s.title }))]} />
                            </FormField>
                        )}
                        <FormField label="Marks per question">
                            <TextInput type="number" min={0} value={questionMarks}
                                onChange={(e) => setQuestionMarks(Number(e.target.value))} />
                        </FormField>
                    </div>

                    {/* Question List */}
                    <div className="max-h-[320px] overflow-y-auto space-y-1.5 custom-scrollbar">
                        {searchingQuestions ? (
                            <div className="flex items-center justify-center py-8">
                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-[var(--color-accent)]" />
                            </div>
                        ) : questionSearchResults.length === 0 ? (
                            <p className="text-sm text-[var(--color-text-secondary)] text-center py-8">
                                {questionSearch ? "No questions found. Try a different search term." : "No questions available in the bank."}
                            </p>
                        ) : (
                            questionSearchResults.map((q: AnyObj) => {
                                const isSelected = selectedQuestionIds.has(q.id)
                                return (
                                    <button
                                        key={q.id}
                                        type="button"
                                        onClick={() => toggleQuestionSelection(q.id)}
                                        className={`w-full text-left p-3 rounded-lg border transition-all ${isSelected
                                            ? "bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30"
                                            : "bg-[var(--color-bg)] border-[var(--color-border)] hover:border-[var(--color-primary)]/20"
                                            }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors ${isSelected
                                                ? "bg-[var(--color-primary)] border-[var(--color-primary)]"
                                                : "border-[var(--color-border)]"
                                                }`}>
                                                {isSelected && <CheckCircle className="w-3 h-3 text-white" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-medium text-[var(--color-heading)] text-sm truncate">{q.title}</p>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-xs px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 capitalize">{(q.type || q.question_type || "")?.replace("_", " ")}</span>
                                                    <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 capitalize">{q.difficulty}</span>
                                                    {q.topic && <span className="text-xs text-[var(--color-text-secondary)]">• {q.topic}</span>}
                                                </div>
                                            </div>
                                        </div>
                                    </button>
                                )
                            })
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between pt-3 border-t border-[var(--color-glass-border)]">
                        <span className="text-sm text-[var(--color-text-secondary)]">
                            {selectedQuestionIds.size} question{selectedQuestionIds.size !== 1 ? "s" : ""} selected
                        </span>
                        <div className="flex gap-3">
                            <Button variant="neutral" onClick={() => setShowAddQuestionModal(false)}>Cancel</Button>
                            <Button onClick={handleAddQuestions} disabled={selectedQuestionIds.size === 0 || addingQuestions}>
                                {addingQuestions ? "Adding..." : `Add ${selectedQuestionIds.size} Question${selectedQuestionIds.size !== 1 ? "s" : ""}`}
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>
        </div>
    )
}

function InfoCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-4 flex items-start gap-3">
            <div className="mt-0.5">{icon}</div>
            <div>
                <p className="text-xs text-[var(--color-text-secondary)]">{label}</p>
                <p className="text-sm font-medium text-[var(--color-heading)] mt-0.5">{value}</p>
            </div>
        </div>
    )
}

function SettingItem({ label, value }: { label: string; value: boolean }) {
    return (
        <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${value ? "bg-green-400" : "bg-gray-500"}`} />
            <span className="text-[var(--color-text-secondary)]">{label}</span>
        </div>
    )
}
