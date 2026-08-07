"use client"
import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { FormField, TextInput, TextArea, SelectInput, Toggle } from "@/components/ui/FormField"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import {
    ArrowLeft,
    ArrowRight,
    Plus,
    Trash2,
    ChevronDown,
    ChevronUp,
    GripVertical,
    Users,
    Shuffle,
    ListOrdered,
    FileEdit,
    Check,
    Search,
    CheckCircle,
} from "lucide-react"
import {
    AssessmentSection,
    AssessmentQuestionGroup,
    Invitee,
    OrgQuestionType,
    Difficulty,
    NegMarkingType,
    SelectionMode,
    Subject,
    QUESTION_TYPE_LABELS,
    DIFFICULTY_LABELS,
} from "@/lib/types"

const STEPS = [
    { id: 1, label: "Basic Info", icon: FileEdit },
    { id: 2, label: "Sections & Questions", icon: ListOrdered },
    { id: 3, label: "Invitees", icon: Users },
    { id: 4, label: "Review & Submit", icon: Check },
]

const QUESTION_TYPE_OPTIONS = Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => ({ value, label }))
const DIFFICULTY_OPTIONS = Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }))
const NEG_MARKING_OPTIONS = [
    { value: "none", label: "None" },
    { value: "fixed", label: "Fixed" },
    { value: "percentage", label: "Percentage" },
]

function generateTempId() {
    return `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export default function CreateAssessmentPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const editId = searchParams.get("edit")
    const isEditMode = Boolean(editId)
    const [step, setStep] = useState(1)
    const [submitting, setSubmitting] = useState(false)
    const [subjects, setSubjects] = useState<Subject[]>([])
    const [loadingEdit, setLoadingEdit] = useState(false)

    const token = getToken()

    // ─── Form State ───────────────────────────────────────────
    const [title, setTitle] = useState("")
    const [description, setDescription] = useState("")
    const [subjectId, setSubjectId] = useState("")
    const [startDate, setStartDate] = useState("")
    const [endDate, setEndDate] = useState("")
    const [durationMinutes, setDurationMinutes] = useState<number | "">("")
    const [allowBackAndForth, setAllowBackAndForth] = useState(false)
    const [shuffleQuestions, setShuffleQuestions] = useState(false)
    const [shuffleOptions, setShuffleOptions] = useState(false)
    const [isOpenToAll, setIsOpenToAll] = useState(false)
    const [enableScreenRecording, setEnableScreenRecording] = useState(false)
    const [enableVideoRecording, setEnableVideoRecording] = useState(false)
    const [enableAudioRecording, setEnableAudioRecording] = useState(false)
    const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(false)
    const [defaultNegativeMarkingType, setDefaultNegativeMarkingType] = useState<NegMarkingType>("none")
    const [defaultNegativeValue, setDefaultNegativeValue] = useState(0)

    // Sections
    const [sections, setSections] = useState<AssessmentSection[]>([
        { tempId: generateTempId(), title: "Section 1", displayOrder: 1 },
    ])

    // Question groups — uses sectionIndex (0-based) to reference a section
    const [questionGroups, setQuestionGroups] = useState<AssessmentQuestionGroup[]>([])

    // Invitees
    const [invitees, setInvitees] = useState<Invitee[]>([])
    const [inviteeEmail, setInviteeEmail] = useState("")
    const [inviteeName, setInviteeName] = useState("")
    const [bulkInviteText, setBulkInviteText] = useState("")

    // Expanded sections for question editing
    const [expandedSection, setExpandedSection] = useState<number | null>(null)

    // CUSTOM mode — question bank search
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [bankQuestions, setBankQuestions] = useState<any[]>([])
    const [bankSearch, setBankSearch] = useState("")
    const [bankLoading, setBankLoading] = useState(false)
    const [activeCustomGroup, setActiveCustomGroup] = useState<number | null>(null)
    const [bankSubjectFilter, setBankSubjectFilter] = useState("")

    const fetchBankQuestions = async (search: string, filterSubjectId?: string) => {
        setBankLoading(true)
        try {
            const params = new URLSearchParams({ limit: "50" })
            if (search.trim()) params.set("search", search)
            if (filterSubjectId) params.set("subjectId", filterSubjectId)
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank?${params}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                setBankQuestions(data.data || data.questions || [])
            }
        } catch { /* ignore */ }
        finally { setBankLoading(false) }
    }

    const openCustomPicker = (groupIndex: number) => {
        setActiveCustomGroup(groupIndex)
        setBankSearch("")
        setBankSubjectFilter("")
        fetchBankQuestions("")
    }

    const toggleCustomQuestion = (groupIndex: number, questionId: string) => {
        setQuestionGroups(prev => prev.map((qg, i) => {
            if (i !== groupIndex) return qg
            const ids = qg.questionIds || []
            return { ...qg, questionIds: ids.includes(questionId) ? ids.filter(id => id !== questionId) : [...ids, questionId] }
        }))
    }

    const fetchSubjects = useCallback(async () => {
        if (!token) return
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/subjects`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                const raw = data.subjects || data.data || (Array.isArray(data) ? data : [])
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                setSubjects(raw.map((s: any) => ({
                    id: s.id,
                    name: s.name,
                    displayName: s.displayName || s.display_name || s.name,
                    description: s.description,
                    is_active: s.is_active,
                })))
            }
        } catch {
            /* ignore */
        }
    }, [token])

    useEffect(() => {
        fetchSubjects()
    }, [fetchSubjects])

    // ─── Edit Mode: Fetch & Pre-fill ──────────────────────────
    useEffect(() => {
        if (!editId || !token) return
        // Just trim to YYYY-MM-DDTHH:MM — no timezone conversion
        const toLocalInput = (v: string | null) => {
            if (!v) return ""
            // If it's already in "YYYY-MM-DDTHH:MM" format or ISO without Z, just slice
            return v.slice(0, 16)
        }

        const load = async () => {
            setLoadingEdit(true)
            try {
                const res = await fetch(`${ADMIN_BASE_URL}/assessments/${editId}`, {
                    headers: { Authorization: `Bearer ${token}` },
                })
                if (!res.ok) {
                    toast.error("Failed to load assessment")
                    router.push("/assessments")
                    return
                }
                const data = await res.json()
                const a = data.assessment || data.data || data

                // Basic Info
                setTitle(a.title || "")
                setDescription(a.description || "")
                setSubjectId(a.subject_id || a.subjectId || "")
                setStartDate(toLocalInput(a.start_time || a.startDate || a.start_date))
                setEndDate(toLocalInput(a.end_time || a.endDate || a.end_date))
                setDurationMinutes(a.duration_minutes ?? a.durationMinutes ?? "")
                setAllowBackAndForth(a.allow_back_and_forth ?? a.allowBackAndForth ?? false)
                setShuffleQuestions(a.shuffle_questions ?? a.shuffleQuestions ?? false)
                setShuffleOptions(a.shuffle_options ?? a.shuffleOptions ?? false)
                setIsOpenToAll(a.is_open_to_all ?? a.isOpenToAll ?? false)
                setEnableScreenRecording(a.enable_screen_recording ?? a.enableScreenRecording ?? false)
                setEnableVideoRecording(a.enable_video_recording ?? a.enableVideoRecording ?? false)
                setEnableAudioRecording(a.enable_audio_recording ?? a.enableAudioRecording ?? false)
                setNegativeMarkingEnabled(a.negative_marking_enabled ?? a.negativeMarkingEnabled ?? false)
                setDefaultNegativeMarkingType(a.default_negative_type ?? a.default_negative_marking_type ?? a.defaultNegativeMarkingType ?? "none")
                setDefaultNegativeValue(a.default_negative_value ?? a.defaultNegativeValue ?? 0)

                // Sections
                if (a.sections && a.sections.length > 0) {
                    setSections(a.sections.map((s: any) => ({
                        tempId: s.id || generateTempId(),
                        title: s.title || "Untitled",
                        description: s.description || "",
                        displayOrder: s.display_order ?? s.displayOrder ?? 0,
                        sectionTimeLimit: s.section_time_limit || s.sectionTimeLimit || undefined,
                    })))
                }

                // Questions — map back from flat list to CUSTOM question groups by section
                if (a.questions && a.questions.length > 0) {
                    const sectionMap: Record<string, string[]> = {}
                    let marks = 1
                    for (const q of a.questions) {
                        const secTitle = q.section_title || "Section 1"
                        if (!sectionMap[secTitle]) sectionMap[secTitle] = []
                        sectionMap[secTitle].push(q.question_id || q.questionId || q.id)
                        if (q.marks) marks = q.marks
                    }
                    const secs = a.sections || []
                    const groups = Object.entries(sectionMap).map(([secTitle, ids]) => ({
                        tempId: generateTempId(),
                        mode: "CUSTOM" as const,
                        sectionIndex: Math.max(0, secs.findIndex((s: any) => s.title === secTitle)),
                        marks,
                        questionIds: ids,
                        randomRows: [{ difficulty: "easy" as const, count: 5 }],
                        filters: { type: "mcq" as const, subjectId: "" },
                    }))
                    if (groups.length > 0) setQuestionGroups(groups)
                }

                // Invitees
                if (a.invitees && a.invitees.length > 0) {
                    setInvitees(a.invitees.map((inv: any) => ({
                        userId: inv.user_id || inv.userId,
                        email: inv.email || "",
                        fullName: inv.full_name || inv.fullName || "",
                    })))
                }
            } catch {
                toast.error("Error loading assessment")
            } finally {
                setLoadingEdit(false)
            }
        }
        load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editId, token])

    const subjectOptions = [{ value: "", label: "Select subject" }, ...subjects.map((s) => ({ value: s.id, label: s.displayName }))]

    // ─── Section Management ───────────────────────────────────
    const addSection = () => {
        setSections((prev) => [
            ...prev,
            {
                tempId: generateTempId(),
                title: `Section ${prev.length + 1}`,
                displayOrder: prev.length + 1,
            },
        ])
    }

    const updateSection = (index: number, updates: Partial<AssessmentSection>) => {
        setSections((prev) => prev.map((s, i) => (i === index ? { ...s, ...updates } : s)))
    }

    const removeSection = (index: number) => {
        if (sections.length <= 1) return toast.error("At least one section is required")
        setSections((prev) => prev.filter((_, i) => i !== index))
        // Remove all question groups referencing this section index, and shift higher indices down
        setQuestionGroups((prev) =>
            prev
                .filter((qg) => qg.sectionIndex !== index)
                .map((qg) => (qg.sectionIndex > index ? { ...qg, sectionIndex: qg.sectionIndex - 1 } : qg))
        )
    }

    const moveSection = (index: number, direction: "up" | "down") => {
        const newSections = [...sections]
        const swapIndex = direction === "up" ? index - 1 : index + 1
        if (swapIndex < 0 || swapIndex >= newSections.length) return
            ;[newSections[index], newSections[swapIndex]] = [newSections[swapIndex], newSections[index]]
        newSections.forEach((s, i) => (s.displayOrder = i + 1))
        // Also update question group section indices
        setQuestionGroups((prev) =>
            prev.map((qg) => {
                if (qg.sectionIndex === index) return { ...qg, sectionIndex: swapIndex }
                if (qg.sectionIndex === swapIndex) return { ...qg, sectionIndex: index }
                return qg
            })
        )
        setSections(newSections)
    }

    const addQuestionGroup = (sectionIndex: number, mode: SelectionMode) => {
        const group: AssessmentQuestionGroup = {
            mode,
            sectionIndex,
            marks: 1,
            ...(mode === "RANDOM" ? {
                filters: { type: "mcq" as OrgQuestionType },
                randomRows: [
                    { difficulty: "easy" as Difficulty, count: 5 },
                    { difficulty: "medium" as Difficulty, count: 5 },
                    { difficulty: "hard" as Difficulty, count: 5 },
                ],
            } : {}),
            ...(mode === "CUSTOM" ? { questionIds: [] } : {}),
        }
        setQuestionGroups((prev) => [...prev, group])
    }

    const updateQuestionGroup = (index: number, updates: Partial<AssessmentQuestionGroup>) => {
        setQuestionGroups((prev) => prev.map((qg, i) => (i === index ? { ...qg, ...updates } : qg)))
    }

    const removeQuestionGroup = (index: number) => {
        setQuestionGroups((prev) => prev.filter((_, i) => i !== index))
    }

    // ─── Invitee Management ───────────────────────────────────
    const addInvitee = () => {
        if (!inviteeEmail.trim()) return toast.error("Email is required")
        if (invitees.some((inv) => inv.email === inviteeEmail.trim())) return toast.error("Already added")
        setInvitees((prev) => [...prev, { email: inviteeEmail.trim(), fullName: inviteeName.trim() }])
        setInviteeEmail("")
        setInviteeName("")
    }

    const parseBulkInvitees = () => {
        const lines = bulkInviteText.split("\n").filter(Boolean)
        const newInvitees: Invitee[] = []
        for (const line of lines) {
            const parts = line.split(",").map((p) => p.trim())
            const email = parts[0]
            const fullName = parts[1] || ""
            if (email && !invitees.some((inv) => inv.email === email) && !newInvitees.some((inv) => inv.email === email)) {
                newInvitees.push({ email, fullName })
            }
        }
        if (newInvitees.length === 0) return toast.error("No valid invitees found")
        setInvitees((prev) => [...prev, ...newInvitees])
        setBulkInviteText("")
        toast.success(`Added ${newInvitees.length} invitees`)
    }

    const removeInvitee = (index: number) => {
        setInvitees((prev) => prev.filter((_, i) => i !== index))
    }

    // ─── Validation ───────────────────────────────────────────
    const validateStep = (s: number): boolean => {
        if (s === 1) {
            if (!title.trim()) { toast.error("Title is required"); return false }
        }
        if (s === 2) {
            if (sections.length === 0) { toast.error("At least one section is required"); return false }
        }
        return true
    }

    const nextStep = () => {
        if (!validateStep(step)) return
        setStep((s) => Math.min(s + 1, 4))
    }

    const prevStep = () => setStep((s) => Math.max(s - 1, 1))

    // ─── Submit ───────────────────────────────────────────────
    const handleSubmit = async () => {
        if (!token) return
        if (!title.trim()) return toast.error("Title is required")
        setSubmitting(true)

        // Send datetime-local value as-is (no timezone conversion)
        // DB uses TIMESTAMP without timezone, so just append :00 for seconds
        const formatDate = (val: string) => {
            if (!val) return undefined
            // datetime-local gives "YYYY-MM-DDTHH:MM", just add seconds
            return val.length === 16 ? val + ":00" : val
        }

        // Build questions array matching backend spec
        const questionsPayload: Record<string, unknown>[] = []
        for (const qg of questionGroups) {
            const sectionTitle = sections[qg.sectionIndex]?.title || "Section 1"

            if (qg.mode === "CUSTOM") {
                questionsPayload.push({
                    selectionMode: "CUSTOM",
                    sectionRef: sectionTitle,
                    customQuestions: (qg.questionIds || []).map(qId => ({
                        questionId: qId,
                        marks: qg.marks || 1,
                    })),
                })
            }

            if (qg.mode === "RANDOM") {
                // Each randomRow becomes a separate question group
                for (const row of (qg.randomRows || [])) {
                    questionsPayload.push({
                        selectionMode: "RANDOM",
                        sectionRef: sectionTitle,
                        questionType: qg.filters?.type || undefined,
                        subjectId: qg.filters?.subjectId || undefined,
                        difficultyLevel: row.difficulty,
                        numberOfQuestions: row.count,
                        marks: qg.marks || 1,
                    })
                }
            }
        }

        const payload = {
            title,
            description: description || undefined,
            subjectId: subjectId || undefined,
            startDate: formatDate(startDate),
            endDate: formatDate(endDate),
            durationMinutes: durationMinutes || undefined,
            allowBackAndForth,
            shuffleQuestions,
            shuffleOptions,
            isOpenToAll,
            enableScreenRecording,
            enableVideoRecording,
            enableAudioRecording,
            negativeMarkingEnabled,
            defaultNegativeMarkingType,
            defaultNegativeValue,
            sections: sections.map((s, i) => ({
                title: s.title,
                description: s.description || undefined,
                displayOrder: i,
                sectionTimeLimit: s.sectionTimeLimit || undefined,
            })),
            questions: questionsPayload,
            invitees: invitees.map(inv => ({
                userId: inv.userId || undefined,
                email: inv.email,
                fullName: inv.fullName || undefined,
            })),
        }

        try {
            const url = isEditMode
                ? `${ADMIN_BASE_URL}/assessments/${editId}`
                : `${ADMIN_BASE_URL}/assessments`
            const method = isEditMode ? "PUT" : "POST"

            const res = await fetch(url, {
                method,
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            })

            if (res.ok) {
                toast.success(isEditMode ? "Assessment updated!" : "Assessment created!")
                router.push("/assessments")
            } else {
                const err = await res.json()
                toast.error(err.message || `Failed to ${isEditMode ? "update" : "create"} assessment`)
            }
        } catch {
            toast.error(`Error ${isEditMode ? "updating" : "creating"} assessment`)
        } finally {
            setSubmitting(false)
        }
    }

    // ─── Render ───────────────────────────────────────────────
    if (loadingEdit) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[var(--color-primary)]" />
            </div>
        )
    }

    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            {/* Header */}
            <div className="flex items-center gap-4">
                <button onClick={() => router.push("/assessments")} className="text-[var(--color-text-secondary)] hover:text-white transition-colors">
                    <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">{isEditMode ? "Edit Assessment" : "Create Assessment"}</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                        Step {step} of 4 — {STEPS[step - 1].label}
                    </p>
                </div>
            </div>

            {/* Step Indicator */}
            <div className="glass-card p-4">
                <div className="flex items-center justify-between relative">
                    <div className="absolute top-5 left-8 right-8 h-0.5 bg-[var(--color-neutral-border)]" />
                    <div
                        className="absolute top-5 left-8 h-0.5 bg-[var(--color-primary)] transition-all duration-500 ease-out"
                        style={{ width: `${((step - 1) / (STEPS.length - 1)) * (100 - 10)}%` }}
                    />

                    {STEPS.map((s) => {
                        const Icon = s.icon
                        const isActive = step === s.id
                        const isDone = step > s.id
                        return (
                            <button
                                key={s.id}
                                onClick={() => { if (s.id < step) setStep(s.id) }}
                                className="relative z-10 flex flex-col items-center gap-2"
                            >
                                <div
                                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${isActive
                                        ? "bg-[var(--color-primary)] text-white shadow-lg shadow-[var(--color-primary)]/30"
                                        : isDone
                                            ? "bg-green-500 text-white"
                                            : "bg-[var(--color-background)] border border-[var(--color-neutral-border)] text-[var(--color-text-secondary)]"
                                        }`}
                                >
                                    {isDone ? <Check className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                                </div>
                                <span className={`text-xs font-medium whitespace-nowrap ${isActive ? "text-[var(--color-primary)]" : isDone ? "text-green-400" : "text-[var(--color-text-secondary)]"}`}>
                                    {s.label}
                                </span>
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Step Content */}
            <div className="glass-card p-8">
                {/* ─── Step 1: Basic Info ─── */}
                {step === 1 && (
                    <div className="space-y-6">
                        <FormField label="Assessment Title" required>
                            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. DSA Mock Test - Week 1" />
                        </FormField>

                        <FormField label="Description">
                            <TextArea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Practice test covering arrays, strings, and linked lists" rows={3} />
                        </FormField>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <FormField label="Subject">
                                <SelectInput value={subjectId} onChange={(e) => setSubjectId(e.target.value)} options={subjectOptions} />
                            </FormField>
                            <FormField label="Start Time">
                                <TextInput type="datetime-local" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                            </FormField>
                            <FormField label="End Time">
                                <TextInput type="datetime-local" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                            </FormField>
                        </div>

                        <FormField label="Duration (minutes)">
                            <TextInput
                                type="number"
                                min={1}
                                value={durationMinutes}
                                onChange={(e) => setDurationMinutes(e.target.value ? Number(e.target.value) : "")}
                                placeholder="e.g. 90"
                                className="max-w-[200px]"
                            />
                        </FormField>

                        {/* Toggles */}
                        <div className="border-t border-[var(--color-glass-border)] pt-6">
                            <h3 className="text-sm font-semibold text-[var(--color-heading)] mb-4 uppercase tracking-wider">Assessment Options</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Toggle checked={allowBackAndForth} onChange={setAllowBackAndForth} label="Allow back & forth" description="Students can return to previous questions" />
                                <Toggle checked={shuffleQuestions} onChange={setShuffleQuestions} label="Shuffle questions" description="Randomize question order per student" />
                                <Toggle checked={shuffleOptions} onChange={setShuffleOptions} label="Shuffle MCQ options" description="Randomize MCQ choice order" />
                            </div>
                        </div>

                        {/* Proctoring */}
                        <div className="border-t border-[var(--color-glass-border)] pt-6">
                            <h3 className="text-sm font-semibold text-[var(--color-heading)] mb-4 uppercase tracking-wider">Proctoring</h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <Toggle checked={enableScreenRecording} onChange={setEnableScreenRecording} label="Screen recording" />
                                <Toggle checked={enableVideoRecording} onChange={setEnableVideoRecording} label="Webcam recording" />
                                <Toggle checked={enableAudioRecording} onChange={setEnableAudioRecording} label="Audio recording" />
                            </div>
                        </div>

                        {/* Negative Marking */}
                        <div className="border-t border-[var(--color-glass-border)] pt-6">
                            <h3 className="text-sm font-semibold text-[var(--color-heading)] mb-4 uppercase tracking-wider">Negative Marking Defaults</h3>
                            <Toggle checked={negativeMarkingEnabled} onChange={setNegativeMarkingEnabled} label="Enable negative marking" />
                            {negativeMarkingEnabled && (
                                <div className="grid grid-cols-2 gap-4 mt-4">
                                    <FormField label="Type">
                                        <SelectInput
                                            value={defaultNegativeMarkingType}
                                            onChange={(e) => setDefaultNegativeMarkingType(e.target.value as NegMarkingType)}
                                            options={NEG_MARKING_OPTIONS}
                                        />
                                    </FormField>
                                    <FormField label="Value">
                                        <TextInput
                                            type="number"
                                            min={0}
                                            step={0.25}
                                            value={defaultNegativeValue}
                                            onChange={(e) => setDefaultNegativeValue(Number(e.target.value))}
                                        />
                                    </FormField>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ─── Step 2: Sections & Questions ─── */}
                {step === 2 && (
                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold text-[var(--color-heading)]">Sections</h3>
                            <Button size="sm" variant="neutral" onClick={addSection}>
                                <Plus className="w-4 h-4 mr-1" /> Add Section
                            </Button>
                        </div>

                        {sections.map((section, sIndex) => {
                            const sectionGroups = questionGroups
                                .map((qg, i) => ({ ...qg, _index: i }))
                                .filter((qg) => qg.sectionIndex === sIndex)
                            const isExpanded = expandedSection === sIndex

                            return (
                                <div key={section.tempId} className="rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)] overflow-hidden">
                                    {/* Section Header */}
                                    <div
                                        className="flex items-center gap-3 p-4 cursor-pointer hover:bg-[var(--color-neutral)] transition-colors"
                                        onClick={() => setExpandedSection(isExpanded ? null : sIndex)}
                                    >
                                        <GripVertical className="w-4 h-4 text-[var(--color-text-secondary)]" />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-medium text-[var(--color-heading)]">{section.title}</span>
                                                <span className="text-xs text-[var(--color-text-secondary)]">
                                                    ({sectionGroups.length} question group{sectionGroups.length !== 1 ? "s" : ""})
                                                </span>
                                            </div>
                                            {section.sectionTimeLimit && (
                                                <span className="text-xs text-[var(--color-text-secondary)]">{section.sectionTimeLimit} min</span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button type="button" onClick={(e) => { e.stopPropagation(); moveSection(sIndex, "up") }} disabled={sIndex === 0} className="p-1 text-[var(--color-text-secondary)] hover:text-white disabled:opacity-30 transition-colors">
                                                <ChevronUp className="w-4 h-4" />
                                            </button>
                                            <button type="button" onClick={(e) => { e.stopPropagation(); moveSection(sIndex, "down") }} disabled={sIndex === sections.length - 1} className="p-1 text-[var(--color-text-secondary)] hover:text-white disabled:opacity-30 transition-colors">
                                                <ChevronDown className="w-4 h-4" />
                                            </button>
                                            <button type="button" onClick={(e) => { e.stopPropagation(); removeSection(sIndex) }} className="p-1 text-[var(--color-text-secondary)] hover:text-red-400 transition-colors">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                        {isExpanded ? <ChevronUp className="w-5 h-5 text-[var(--color-text-secondary)]" /> : <ChevronDown className="w-5 h-5 text-[var(--color-text-secondary)]" />}
                                    </div>

                                    {/* Section Body */}
                                    {isExpanded && (
                                        <div className="border-t border-[var(--color-neutral-border)] p-4 space-y-4">
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                <FormField label="Section Title" required>
                                                    <TextInput
                                                        value={section.title}
                                                        onChange={(e) => updateSection(sIndex, { title: e.target.value })}
                                                        placeholder="e.g. Section A — MCQs"
                                                    />
                                                </FormField>
                                                <FormField label="Description">
                                                    <TextInput
                                                        value={section.description || ""}
                                                        onChange={(e) => updateSection(sIndex, { description: e.target.value })}
                                                        placeholder="Answer all questions"
                                                    />
                                                </FormField>
                                                <FormField label="Time Limit (min)">
                                                    <TextInput
                                                        type="number"
                                                        min={1}
                                                        value={section.sectionTimeLimit || ""}
                                                        onChange={(e) => updateSection(sIndex, { sectionTimeLimit: e.target.value ? Number(e.target.value) : undefined })}
                                                        placeholder="e.g. 30"
                                                    />
                                                </FormField>
                                            </div>

                                            {/* Question Groups */}
                                            <div className="space-y-3">
                                                <h4 className="text-sm font-medium text-[var(--color-body)]">Question Groups</h4>

                                                {sectionGroups.map((group) => (
                                                    <div key={group._index} className="p-4 rounded-lg bg-[var(--color-secondary)] border border-[var(--color-glass-border)] space-y-3">
                                                        <div className="flex items-center justify-between">
                                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${group.mode === "RANDOM"
                                                                ? "bg-blue-500/10 text-blue-400"
                                                                : group.mode === "CUSTOM"
                                                                    ? "bg-purple-500/10 text-purple-400"
                                                                    : "bg-green-500/10 text-green-400"
                                                                }`}>
                                                                {group.mode === "RANDOM" && <Shuffle className="w-3 h-3" />}
                                                                {group.mode === "CUSTOM" && <ListOrdered className="w-3 h-3" />}

                                                                {group.mode}
                                                            </span>
                                                            <button type="button" onClick={() => removeQuestionGroup(group._index)} className="text-[var(--color-text-secondary)] hover:text-red-400 transition-colors">
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>

                                                        {/* Marks per question (common to all modes) */}
                                                        <FormField label="Marks per question">
                                                            <TextInput
                                                                type="number"
                                                                min={0}
                                                                value={group.marks || ""}
                                                                onChange={(e) => updateQuestionGroup(group._index, { marks: Number(e.target.value) })}
                                                                className="max-w-[160px]"
                                                            />
                                                        </FormField>

                                                        {/* RANDOM mode — difficulty rows */}
                                                        {group.mode === "RANDOM" && (
                                                            <div className="space-y-3">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                                    <FormField label="Subject">
                                                                        <SelectInput
                                                                            value={group.filters?.subjectId || ""}
                                                                            onChange={(e) => updateQuestionGroup(group._index, {
                                                                                filters: { ...group.filters, subjectId: e.target.value || undefined }
                                                                            })}
                                                                            options={[{ value: "", label: "Any Subject" }, ...subjects.map(s => ({ value: s.id, label: s.displayName }))]}
                                                                        />
                                                                    </FormField>
                                                                    <FormField label="Question Type">
                                                                        <SelectInput
                                                                            value={group.filters?.type || ""}
                                                                            onChange={(e) => updateQuestionGroup(group._index, {
                                                                                filters: { ...group.filters, type: (e.target.value || undefined) as OrgQuestionType | undefined }
                                                                            })}
                                                                            options={[{ value: "", label: "Any" }, ...QUESTION_TYPE_OPTIONS]}
                                                                        />
                                                                    </FormField>
                                                                </div>

                                                                <div className="space-y-2">
                                                                    <p className="text-xs font-medium text-[var(--color-body)]">Questions per Difficulty</p>
                                                                    <div className="space-y-2">
                                                                        {(group.randomRows || []).map((row, rIdx) => (
                                                                            <div key={rIdx} className="flex items-center gap-3">
                                                                                <SelectInput
                                                                                    value={row.difficulty}
                                                                                    onChange={(e) => {
                                                                                        const rows = [...(group.randomRows || [])]
                                                                                        rows[rIdx] = { ...rows[rIdx], difficulty: e.target.value as Difficulty }
                                                                                        updateQuestionGroup(group._index, { randomRows: rows })
                                                                                    }}
                                                                                    options={DIFFICULTY_OPTIONS}
                                                                                    className="w-[140px]"
                                                                                />
                                                                                <TextInput
                                                                                    type="number"
                                                                                    min={0}
                                                                                    value={row.count}
                                                                                    onChange={(e) => {
                                                                                        const rows = [...(group.randomRows || [])]
                                                                                        rows[rIdx] = { ...rows[rIdx], count: Number(e.target.value) }
                                                                                        updateQuestionGroup(group._index, { randomRows: rows })
                                                                                    }}
                                                                                    className="w-[80px]"
                                                                                    placeholder="Count"
                                                                                />
                                                                                <span className="text-xs text-[var(--color-text-secondary)]">questions</span>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        const rows = (group.randomRows || []).filter((_, i) => i !== rIdx)
                                                                                        updateQuestionGroup(group._index, { randomRows: rows })
                                                                                    }}
                                                                                    className="text-[var(--color-text-secondary)] hover:text-red-400 transition-colors p-1"
                                                                                >
                                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                                </button>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            const rows = [...(group.randomRows || []), { difficulty: "easy" as Difficulty, count: 5 }]
                                                                            updateQuestionGroup(group._index, { randomRows: rows })
                                                                        }}
                                                                        className="inline-flex items-center gap-1.5 text-xs text-[var(--color-primary)] hover:underline pt-1"
                                                                    >
                                                                        <Plus className="w-3 h-3" /> Add difficulty level
                                                                    </button>
                                                                </div>

                                                                <p className="text-xs text-[var(--color-text-secondary)]">
                                                                    Total: {(group.randomRows || []).reduce((sum, r) => sum + r.count, 0)} questions
                                                                </p>
                                                            </div>
                                                        )}

                                                        {/* CUSTOM mode — searchable question picker */}
                                                        {group.mode === "CUSTOM" && (
                                                            <div className="space-y-3">
                                                                {/* Selected questions summary */}
                                                                <p className="text-xs text-[var(--color-text-secondary)]">
                                                                    {(group.questionIds || []).length} question{(group.questionIds || []).length !== 1 ? "s" : ""} selected
                                                                </p>

                                                                {/* Search & filter */}
                                                                {activeCustomGroup === group._index ? (
                                                                    <div className="space-y-3">
                                                                        <div className="flex gap-2">
                                                                            <div className="relative flex-1">
                                                                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
                                                                                <TextInput
                                                                                    value={bankSearch}
                                                                                    onChange={(e) => setBankSearch(e.target.value)}
                                                                                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fetchBankQuestions(bankSearch, bankSubjectFilter) } }}
                                                                                    placeholder="Search questions..."
                                                                                    className="pl-9"
                                                                                    autoFocus
                                                                                />
                                                                            </div>
                                                                            <Button type="button" size="sm" onClick={() => fetchBankQuestions(bankSearch, bankSubjectFilter)} disabled={bankLoading}>
                                                                                {bankLoading ? "..." : "Search"}
                                                                            </Button>
                                                                        </div>
                                                                        <SelectInput
                                                                            value={bankSubjectFilter}
                                                                            onChange={(e) => {
                                                                                setBankSubjectFilter(e.target.value)
                                                                                fetchBankQuestions(bankSearch, e.target.value)
                                                                            }}
                                                                            options={[{ value: "", label: "All Subjects" }, ...subjects.map(s => ({ value: s.id, label: s.displayName }))]}
                                                                            className="max-w-[220px]"
                                                                        />

                                                                        <div className="max-h-[240px] overflow-y-auto space-y-1 custom-scrollbar">
                                                                            {bankLoading ? (
                                                                                <div className="flex items-center justify-center py-6">
                                                                                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-[var(--color-accent)]" />
                                                                                </div>
                                                                            ) : bankQuestions.length === 0 ? (
                                                                                <p className="text-xs text-[var(--color-text-secondary)] text-center py-6">No questions found</p>
                                                                            ) : (
                                                                                bankQuestions.map((q) => {
                                                                                    const isSelected = (group.questionIds || []).includes(q.id)
                                                                                    return (
                                                                                        <button
                                                                                            key={q.id}
                                                                                            type="button"
                                                                                            onClick={() => toggleCustomQuestion(group._index, q.id)}
                                                                                            className={`w-full text-left p-2.5 rounded-lg border transition-all text-sm ${isSelected
                                                                                                ? "bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30"
                                                                                                : "bg-[var(--color-bg)] border-[var(--color-border)] hover:border-[var(--color-primary)]/20"
                                                                                                }`}
                                                                                        >
                                                                                            <div className="flex items-center gap-2.5">
                                                                                                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${isSelected ? "bg-[var(--color-primary)] border-[var(--color-primary)]" : "border-[var(--color-border)]"
                                                                                                    }`}>
                                                                                                    {isSelected && <CheckCircle className="w-2.5 h-2.5 text-white" />}
                                                                                                </div>
                                                                                                <div className="flex-1 min-w-0">
                                                                                                    <p className="font-medium text-[var(--color-heading)] text-xs truncate">{q.title}</p>
                                                                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 capitalize">{(q.type || q.question_type || "")?.replace("_", " ")}</span>
                                                                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 capitalize">{q.difficulty}</span>
                                                                                                    </div>
                                                                                                </div>
                                                                                            </div>
                                                                                        </button>
                                                                                    )
                                                                                })
                                                                            )}
                                                                        </div>

                                                                        <Button type="button" size="sm" variant="neutral" onClick={() => setActiveCustomGroup(null)}>
                                                                            Done
                                                                        </Button>
                                                                    </div>
                                                                ) : (
                                                                    <Button type="button" size="sm" variant="neutral" onClick={() => openCustomPicker(group._index)}>
                                                                        <Search className="w-3.5 h-3.5 mr-1.5" /> Browse & Select Questions
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        )}


                                                    </div>
                                                ))}

                                                {/* Add question group buttons */}
                                                <div className="flex flex-wrap gap-2 pt-2">
                                                    <Button type="button" size="sm" variant="neutral" onClick={() => addQuestionGroup(sIndex, "RANDOM")}>
                                                        <Shuffle className="w-3.5 h-3.5 mr-1.5" /> Random
                                                    </Button>
                                                    <Button type="button" size="sm" variant="neutral" onClick={() => addQuestionGroup(sIndex, "CUSTOM")}>
                                                        <ListOrdered className="w-3.5 h-3.5 mr-1.5" /> Custom
                                                    </Button>

                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}

                {/* ─── Step 3: Invitees ─── */}
                {step === 3 && (
                    <div className="space-y-6">
                        <Toggle
                            checked={isOpenToAll}
                            onChange={setIsOpenToAll}
                            label="Open to all org members"
                            description="Any authenticated member of this organization can take this assessment"
                        />

                        {!isOpenToAll && (
                            <>
                                <div className="border-t border-[var(--color-glass-border)] pt-6">
                                    <h3 className="text-sm font-semibold text-[var(--color-heading)] mb-4">Add Invitees</h3>
                                    <div className="flex items-end gap-3">
                                        <FormField label="Email" required className="flex-1">
                                            <TextInput
                                                value={inviteeEmail}
                                                onChange={(e) => setInviteeEmail(e.target.value)}
                                                placeholder="student@example.com"
                                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addInvitee() } }}
                                            />
                                        </FormField>
                                        <FormField label="Full Name" className="flex-1">
                                            <TextInput
                                                value={inviteeName}
                                                onChange={(e) => setInviteeName(e.target.value)}
                                                placeholder="John Doe"
                                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addInvitee() } }}
                                            />
                                        </FormField>
                                        <Button type="button" onClick={addInvitee} className="mb-0.5">
                                            <Plus className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>

                                {/* Bulk paste */}
                                <div className="border-t border-[var(--color-glass-border)] pt-6">
                                    <FormField label="Bulk Add" description="Paste emails (one per line). Format: email, full name">
                                        <TextArea
                                            value={bulkInviteText}
                                            onChange={(e) => setBulkInviteText(e.target.value)}
                                            placeholder={"student1@mvjce.edu.in, Rahul K\nstudent2@mvjce.edu.in, Priya S"}
                                            rows={4}
                                        />
                                    </FormField>
                                    <Button type="button" size="sm" variant="neutral" onClick={parseBulkInvitees} className="mt-2">
                                        Parse & Add
                                    </Button>
                                </div>

                                {/* Invitee List */}
                                {invitees.length > 0 && (
                                    <div className="border-t border-[var(--color-glass-border)] pt-6">
                                        <div className="flex items-center justify-between mb-3">
                                            <h4 className="text-sm font-medium text-[var(--color-body)]">
                                                Invitees ({invitees.length})
                                            </h4>
                                        </div>
                                        <div className="space-y-1.5 max-h-60 overflow-y-auto">
                                            {invitees.map((inv, i) => (
                                                <div key={i} className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--color-background)] text-sm group">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] text-xs font-medium">
                                                            {inv.fullName ? inv.fullName.charAt(0).toUpperCase() : inv.email.charAt(0).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <span className="text-[var(--color-heading)]">{inv.fullName || inv.email}</span>
                                                            {inv.fullName && <span className="text-xs text-[var(--color-text-secondary)] ml-2">{inv.email}</span>}
                                                        </div>
                                                    </div>
                                                    <button type="button" onClick={() => removeInvitee(i)} className="opacity-0 group-hover:opacity-100 text-[var(--color-text-secondary)] hover:text-red-400 transition-all">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* ─── Step 4: Review ─── */}
                {step === 4 && (
                    <div className="space-y-6">
                        <h3 className="text-lg font-semibold text-[var(--color-heading)]">Review Assessment</h3>

                        {/* Basic Info Summary */}
                        <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)]">
                            <h4 className="text-sm font-medium text-[var(--color-primary)] mb-3">Basic Information</h4>
                            <div className="grid grid-cols-2 gap-3 text-sm">
                                <div>
                                    <span className="text-[var(--color-text-secondary)]">Title</span>
                                    <p className="text-[var(--color-heading)] font-medium">{title || "—"}</p>
                                </div>
                                {description && (
                                    <div className="col-span-2">
                                        <span className="text-[var(--color-text-secondary)]">Description</span>
                                        <p className="text-[var(--color-body)]">{description}</p>
                                    </div>
                                )}
                                <div>
                                    <span className="text-[var(--color-text-secondary)]">Duration</span>
                                    <p className="text-[var(--color-body)]">{durationMinutes ? `${durationMinutes} minutes` : "Not set"}</p>
                                </div>
                                <div>
                                    <span className="text-[var(--color-text-secondary)]">Start</span>
                                    <p className="text-[var(--color-body)]">{startDate ? new Date(startDate).toLocaleString() : "Not set"}</p>
                                </div>
                                <div>
                                    <span className="text-[var(--color-text-secondary)]">End</span>
                                    <p className="text-[var(--color-body)]">{endDate ? new Date(endDate).toLocaleString() : "Not set"}</p>
                                </div>
                            </div>

                            {/* Toggles summary */}
                            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-[var(--color-neutral-border)]">
                                {shuffleQuestions && <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/10 text-blue-400">Shuffle Questions</span>}
                                {shuffleOptions && <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/10 text-blue-400">Shuffle Options</span>}
                                {allowBackAndForth && <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/10 text-blue-400">Back & Forth</span>}
                                {negativeMarkingEnabled && <span className="px-2 py-0.5 rounded-full text-xs bg-yellow-500/10 text-yellow-400">Negative Marking</span>}
                                {enableScreenRecording && <span className="px-2 py-0.5 rounded-full text-xs bg-red-500/10 text-red-400">Screen Recording</span>}
                                {enableVideoRecording && <span className="px-2 py-0.5 rounded-full text-xs bg-red-500/10 text-red-400">Video Recording</span>}
                                {enableAudioRecording && <span className="px-2 py-0.5 rounded-full text-xs bg-red-500/10 text-red-400">Audio Recording</span>}
                            </div>
                        </div>

                        {/* Sections Summary */}
                        <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)]">
                            <h4 className="text-sm font-medium text-[var(--color-primary)] mb-3">
                                Sections ({sections.length})
                            </h4>
                            <div className="space-y-2">
                                {sections.map((s, i) => {
                                    const groups = questionGroups.filter((qg) => qg.sectionIndex === i)
                                    return (
                                        <div key={s.tempId} className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--color-secondary)] text-sm">
                                            <div>
                                                <span className="text-[var(--color-heading)] font-medium">{s.title}</span>
                                                <span className="text-[var(--color-text-secondary)] ml-2">
                                                    — {groups.length} question group{groups.length !== 1 ? "s" : ""}
                                                    {s.sectionTimeLimit ? ` · ${s.sectionTimeLimit} min` : ""}
                                                </span>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Invitees Summary */}
                        <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)]">
                            <h4 className="text-sm font-medium text-[var(--color-primary)] mb-3">Invitees</h4>
                            {isOpenToAll ? (
                                <p className="text-sm text-green-400">Open to all organization members</p>
                            ) : (
                                <p className="text-sm text-[var(--color-body)]">
                                    {invitees.length} student{invitees.length !== 1 ? "s" : ""} invited
                                </p>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Navigation */}
            <div className="flex items-center justify-between">
                <Button variant="neutral" onClick={prevStep} disabled={step === 1}>
                    <ArrowLeft className="w-4 h-4 mr-2" /> Previous
                </Button>
                {step < 4 ? (
                    <Button onClick={nextStep}>
                        Next <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                ) : (
                    <Button onClick={handleSubmit} disabled={submitting}>
                        {submitting ? (isEditMode ? "Saving..." : "Creating...") : (isEditMode ? "Save Changes" : "Create Assessment")}
                    </Button>
                )}
            </div>
        </div>
    )
}
