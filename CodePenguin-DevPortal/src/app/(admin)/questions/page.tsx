"use client"
import { useEffect, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { FormField, TextInput, TextArea, SelectInput, TagsInput, Toggle } from "@/components/ui/FormField"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import { Plus, Search, Eye, Trash2, RotateCcw, ChevronLeft, ChevronRight, Upload, Download, FileSpreadsheet, CheckCircle2, XCircle, X } from "lucide-react"
import {
    OrgQuestion,
    OrgQuestionType,
    Difficulty,
    NegMarkingType,
    EvalType,
    McqOption,
    TestCase,
    Subject,
    QUESTION_TYPE_LABELS,
    DIFFICULTY_LABELS,
    DIFFICULTY_COLORS,
} from "@/lib/types"

const QUESTION_TYPE_OPTIONS = Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => ({ value, label }))
const DIFFICULTY_OPTIONS = Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }))
const NEG_MARKING_OPTIONS = [
    { value: "none", label: "None" },
    { value: "fixed", label: "Fixed" },
    { value: "percentage", label: "Percentage" },
]
const EVAL_TYPE_OPTIONS = [
    { value: "auto", label: "Auto" },
    { value: "manual", label: "Manual" },
    { value: "hybrid", label: "Hybrid" },
]
const LANGUAGE_OPTIONS = [
    { value: "javascript", label: "JavaScript" },
    { value: "python", label: "Python" },
    { value: "java", label: "Java" },
    { value: "cpp", label: "C++" },
    { value: "c", label: "C" },
    { value: "sql", label: "SQL" },
    { value: "typescript", label: "TypeScript" },
    { value: "go", label: "Go" },
    { value: "rust", label: "Rust" },
]

function emptyQuestion(): OrgQuestion {
    return {
        title: "",
        description: "",
        type: "mcq",
        difficulty: "medium",
        defaultMarks: 1,
        negativeMarks: 0,
        negativeMarkingType: "none",
        isReusable: true,
        tags: [],
        options: [
            { text: "", isCorrect: false },
            { text: "", isCorrect: false },
            { text: "", isCorrect: false },
            { text: "", isCorrect: false },
        ],
        allowMultipleCorrect: false,
        explanation: "",
        starterCode: "",
        language: "javascript",
        solutionCode: "",
        testCases: [],
        hints: [],
        expectedOutput: "",
        expectedAnswer: "",
        wordLimit: 100,
        evalType: "manual",
        rubric: "",
    }
}

// ─── MCQ Options Builder ──────────────────────────────────────

function McqOptionsBuilder({
    options,
    onChange,
    allowMultiple,
}: {
    options: McqOption[]
    onChange: (opts: McqOption[]) => void
    allowMultiple: boolean
}) {
    const updateOption = (index: number, field: keyof McqOption, value: string | boolean) => {
        const updated = [...options]
        if (field === "isCorrect" && !allowMultiple && value === true) {
            updated.forEach((o, i) => (o.isCorrect = i === index))
        } else {
            updated[index] = { ...updated[index], [field]: value }
        }
        onChange(updated)
    }

    const addOption = () => onChange([...options, { text: "", isCorrect: false }])
    const removeOption = (i: number) => {
        if (options.length <= 2) return toast.error("Minimum 2 options required")
        onChange(options.filter((_, idx) => idx !== i))
    }

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-[var(--color-body)]">
                    Options <span className="text-red-400">*</span>
                </label>
                <Button type="button" size="sm" variant="neutral" onClick={addOption}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add Option
                </Button>
            </div>
            <div className="space-y-2">
                {options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-3 group">
                        <button
                            type="button"
                            onClick={() => updateOption(i, "isCorrect", !opt.isCorrect)}
                            className={`flex-shrink-0 w-5 h-5 rounded-${allowMultiple ? "md" : "full"} border-2 transition-all duration-200 flex items-center justify-center ${opt.isCorrect
                                ? "bg-green-500 border-green-500"
                                : "border-[var(--color-neutral-border)] hover:border-[var(--color-primary)]"
                                }`}
                        >
                            {opt.isCorrect && (
                                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                            )}
                        </button>
                        <TextInput
                            value={opt.text}
                            onChange={(e) => updateOption(i, "text", e.target.value)}
                            placeholder={`Option ${String.fromCharCode(65 + i)}`}
                            className="flex-1"
                        />
                        <button
                            type="button"
                            onClick={() => removeOption(i)}
                            className="opacity-0 group-hover:opacity-100 text-[var(--color-text-secondary)] hover:text-red-400 transition-all"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                ))}
            </div>
            <p className="text-xs text-[var(--color-text-secondary)]">
                Click the {allowMultiple ? "checkbox" : "circle"} to mark correct answer{allowMultiple ? "(s)" : ""}
            </p>
        </div>
    )
}

// ─── Test Cases Builder ───────────────────────────────────────

function TestCasesBuilder({
    testCases,
    onChange,
}: {
    testCases: TestCase[]
    onChange: (tc: TestCase[]) => void
}) {
    const addTestCase = () => onChange([...testCases, { input: "", expected_output: "", is_hidden: false }])
    const removeTestCase = (i: number) => onChange(testCases.filter((_, idx) => idx !== i))
    const updateTestCase = (i: number, field: keyof TestCase, value: string | boolean) => {
        const updated = [...testCases]
        updated[i] = { ...updated[i], [field]: value }
        onChange(updated)
    }

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-[var(--color-body)]">Test Cases</label>
                <Button type="button" size="sm" variant="neutral" onClick={addTestCase}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add Test Case
                </Button>
            </div>
            {testCases.map((tc, i) => (
                <div key={i} className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)] space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[var(--color-text-secondary)]">Test Case {i + 1}</span>
                        <div className="flex items-center gap-3">
                            <Toggle
                                checked={tc.is_hidden}
                                onChange={(v) => updateTestCase(i, "is_hidden", v)}
                                label="Hidden"
                            />
                            <button type="button" onClick={() => removeTestCase(i)} className="text-[var(--color-text-secondary)] hover:text-red-400 transition-colors">
                                <Trash2 className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Input</label>
                            <TextInput value={tc.input} onChange={(e) => updateTestCase(i, "input", e.target.value)} placeholder="e.g. hello" />
                        </div>
                        <div>
                            <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Expected Output</label>
                            <TextInput value={tc.expected_output} onChange={(e) => updateTestCase(i, "expected_output", e.target.value)} placeholder="e.g. olleh" />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    )
}

// ─── Main Page ────────────────────────────────────────────────

export default function QuestionsPage() {
    const [questions, setQuestions] = useState<OrgQuestion[]>([])
    const [subjects, setSubjects] = useState<Subject[]>([])
    const [loading, setLoading] = useState(true)
    const [showForm, setShowForm] = useState(false)
    const [editingQuestion, setEditingQuestion] = useState<OrgQuestion | null>(null)
    const [viewQuestion, setViewQuestion] = useState<OrgQuestion | null>(null)
    const [form, setForm] = useState<OrgQuestion>(emptyQuestion())
    const [submitting, setSubmitting] = useState(false)
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)

    // Filters
    const [filterType, setFilterType] = useState("")
    const [filterDifficulty, setFilterDifficulty] = useState("")
    const [filterSubject, setFilterSubject] = useState("")
    const [sortOption, setSortOption] = useState("created_at:desc")
    const [search, setSearch] = useState("")

    // Bulk Upload
    const [showBulkUpload, setShowBulkUpload] = useState(false)
    const [bulkSubjectId, setBulkSubjectId] = useState("")
    const [bulkFile, setBulkFile] = useState<File | null>(null)
    const [bulkUploading, setBulkUploading] = useState(false)
    const [bulkResults, setBulkResults] = useState<{ row: number; status: string; title?: string; error?: string }[] | null>(null)
    const [bulkSummary, setBulkSummary] = useState<{ total: number; success: number; failed: number } | null>(null)
    const [dragOver, setDragOver] = useState(false)

    const token = getToken()
    const router = useRouter()

    const fetchQuestions = useCallback(async () => {
        if (!token) return
        setLoading(true)
        try {
            const params = new URLSearchParams({ page: String(page), limit: "20" })
            if (filterType) params.set("type", filterType)
            if (filterDifficulty) params.set("difficulty", filterDifficulty)
            if (filterSubject && filterSubject !== "__none__") params.set("subjectId", filterSubject)
            if (search) params.set("search", search)
            const [sortBy, sortOrder] = sortOption.split(":")
            params.set("sortBy", sortBy)
            params.set("sortOrder", sortOrder)

            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank?${params}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                let fetched = data.questions || []
                // Client-side filter for "no subject" questions
                if (filterSubject === "__none__") {
                    fetched = fetched.filter((q: OrgQuestion) => !q.subjectId)
                }
                setQuestions(fetched)
                setTotalPages(data.pagination?.totalPages || 1)
            } else {
                toast.error("Failed to load questions")
            }
        } catch {
            toast.error("Failed to load questions")
        } finally {
            setLoading(false)
        }
    }, [token, page, filterType, filterDifficulty, filterSubject, sortOption, search])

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
        fetchQuestions()
    }, [fetchQuestions])

    useEffect(() => {
        fetchSubjects()
    }, [fetchSubjects])

    const updateForm = (updates: Partial<OrgQuestion>) => setForm((prev) => ({ ...prev, ...updates }))

    const openCreate = () => {
        setEditingQuestion(null)
        setForm(emptyQuestion())
        setShowForm(true)
    }

    const openEdit = (q: OrgQuestion) => {
        setEditingQuestion(q)
        setForm({
            ...emptyQuestion(),
            ...q,
            options: q.options?.length ? q.options : emptyQuestion().options,
            testCases: q.testCases || [],
            tags: q.tags || [],
        })
        setShowForm(true)
    }

    const submitQuestion = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!token) return

        if (!form.title.trim()) return toast.error("Title is required")
        if (form.type === "mcq") {
            const opts = form.options || []
            if (opts.length < 2) return toast.error("At least 2 options are required")
            if (!opts.some((o) => o.isCorrect)) return toast.error("At least one option must be marked as correct")
            if (opts.some((o) => !o.text.trim())) return toast.error("All option texts are required")
        }

        setSubmitting(true)

        // Build the payload based on type
        const payload: Record<string, unknown> = {
            title: form.title,
            description: form.description || undefined,
            type: form.type,
            difficulty: form.difficulty,
            subjectId: form.subjectId || undefined,
            topic: form.topic || undefined,
            tags: form.tags?.length ? form.tags : undefined,
            defaultMarks: form.defaultMarks,
            negativeMarks: form.negativeMarks || 0,
            negativeMarkingType: form.negativeMarkingType || "none",
            isReusable: form.isReusable ?? true,
        }

        // Type-specific fields
        if (form.type === "mcq") {
            payload.options = form.options?.map(({ text, isCorrect }) => ({ text, isCorrect }))
            payload.allowMultipleCorrect = form.allowMultipleCorrect
            payload.explanation = form.explanation || undefined
        }
        if (["coding", "debugging", "output_based", "sql_query"].includes(form.type)) {
            payload.starterCode = form.starterCode || undefined
            payload.language = form.language || undefined
        }
        if (["coding", "debugging"].includes(form.type)) {
            payload.solutionCode = form.solutionCode || undefined
        }
        if (["coding", "sql_query"].includes(form.type)) {
            payload.testCases = form.testCases?.length ? form.testCases : undefined
        }
        if (form.type === "coding") {
            payload.hints = form.hints?.length ? form.hints : undefined
        }
        if (["output_based", "sql_query"].includes(form.type)) {
            payload.expectedOutput = form.expectedOutput || undefined
        }
        if (form.type === "short_descriptive") {
            payload.expectedAnswer = form.expectedAnswer || undefined
            payload.wordLimit = form.wordLimit
            payload.evalType = form.evalType
        }
        if (form.type === "long_descriptive") {
            payload.rubric = form.rubric || undefined
            payload.wordLimit = form.wordLimit
            payload.evalType = form.evalType
        }

        try {
            const isEditing = !!editingQuestion?.id
            const url = isEditing
                ? `${ADMIN_BASE_URL}/questions/bank/${editingQuestion.id}`
                : `${ADMIN_BASE_URL}/questions/bank`

            const res = await fetch(url, {
                method: isEditing ? "PUT" : "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            })

            if (res.ok) {
                toast.success(isEditing ? "Question updated!" : "Question created!")
                setShowForm(false)
                fetchQuestions()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to save question")
            }
        } catch {
            toast.error("Error saving question")
        } finally {
            setSubmitting(false)
        }
    }

    const toggleDeactivate = async (q: OrgQuestion) => {
        if (!token || !q.id) return
        const action = q.is_active === false ? "activate" : "deactivate"
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/${q.id}/${action}`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success(`Question ${action}d!`)
                fetchQuestions()
            } else {
                toast.error(`Failed to ${action} question`)
            }
        } catch {
            toast.error(`Error ${action} question`)
        }
    }

    const subjectOptions = subjects.map((s) => ({ value: s.id, label: s.displayName }))

    // ─── Bulk Upload ──────────────────────────────────────────────

    const openBulkUpload = () => {
        setBulkFile(null)
        setBulkSubjectId("")
        setBulkResults(null)
        setBulkSummary(null)
        setShowBulkUpload(true)
    }

    const handleBulkUpload = async () => {
        if (!token || !bulkFile) return
        setBulkUploading(true)
        setBulkResults(null)
        setBulkSummary(null)

        try {
            const formData = new FormData()
            formData.append("file", bulkFile)
            if (bulkSubjectId) formData.append("subjectId", bulkSubjectId)

            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/bulk-upload`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            })

            const data = await res.json()

            if (res.ok) {
                setBulkResults(data.results || [])
                setBulkSummary({
                    total: data.total ?? data.results?.length ?? 0,
                    success: data.success ?? data.results?.filter((r: { status: string }) => r.status === "success").length ?? 0,
                    failed: data.failed ?? data.results?.filter((r: { status: string }) => r.status !== "success").length ?? 0,
                })
                toast.success(`Upload complete — ${data.success ?? 0} questions created`)
                fetchQuestions()
            } else {
                toast.error(data.message || "Bulk upload failed")
            }
        } catch {
            toast.error("Error during bulk upload")
        } finally {
            setBulkUploading(false)
        }
    }

    const handleFileDrop = (e: React.DragEvent) => {
        e.preventDefault()
        setDragOver(false)
        const file = e.dataTransfer.files[0]
        if (file && (file.name.endsWith(".csv") || file.type === "text/csv")) {
            setBulkFile(file)
            setBulkResults(null)
        } else {
            toast.error("Please drop a .csv file")
        }
    }

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            setBulkFile(file)
            setBulkResults(null)
        }
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">Question Bank</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">Create and manage questions for your assessments</p>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="neutral" onClick={openBulkUpload}>
                        <Upload className="w-4 h-4 mr-2" /> Bulk Upload
                    </Button>
                    <Button variant="neutral" onClick={() => router.push("/question-builder/new")}>
                        <Plus className="w-4 h-4 mr-2" /> New Coding Question
                    </Button>
                    <Button onClick={openCreate}>
                        <Plus className="w-4 h-4 mr-2" /> Create Question
                    </Button>
                </div>
            </div>

            {/* Filters */}
            <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
                    <TextInput
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                        placeholder="Search questions..."
                        className="pl-9"
                    />
                </div>
                <SelectInput
                    value={filterType}
                    onChange={(e) => { setFilterType(e.target.value); setPage(1) }}
                    options={[{ value: "", label: "All Types" }, ...QUESTION_TYPE_OPTIONS]}
                    className="w-44"
                />
                <SelectInput
                    value={filterDifficulty}
                    onChange={(e) => { setFilterDifficulty(e.target.value); setPage(1) }}
                    options={[{ value: "", label: "All Difficulties" }, ...DIFFICULTY_OPTIONS]}
                    className="w-44"
                />
                <SelectInput
                    value={filterSubject}
                    onChange={(e) => { setFilterSubject(e.target.value); setPage(1) }}
                    options={[
                        { value: "", label: "All Subjects" },
                        { value: "__none__", label: "No Subject (N/A)" },
                        ...subjects.map(s => ({ value: s.id, label: s.displayName }))
                    ]}
                    className="w-48"
                />
                <SelectInput
                    value={sortOption}
                    onChange={(e) => { setSortOption(e.target.value); setPage(1) }}
                    options={[
                        { value: "created_at:desc", label: "Newest First" },
                        { value: "created_at:asc", label: "Oldest First" },
                        { value: "title:asc", label: "Title A → Z" },
                        { value: "title:desc", label: "Title Z → A" },
                        { value: "difficulty:desc", label: "Difficulty ↓" },
                        { value: "default_marks:desc", label: "Highest Marks" },
                        { value: "updated_at:desc", label: "Recently Updated" },
                    ]}
                    className="w-48"
                />
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Title</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Difficulty</TableHead>
                            <TableHead>Marks</TableHead>
                            <TableHead>Topic</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-12 text-[var(--color-text-secondary)]">
                                    <div className="flex items-center justify-center gap-2">
                                        <div className="w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
                                        Loading questions...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : questions.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-12 text-[var(--color-text-secondary)]">
                                    No questions found. Create your first question to get started.
                                </TableCell>
                            </TableRow>
                        ) : (
                            questions.map((q) => (
                                <TableRow key={q.id}>
                                    <TableCell className="font-medium text-[var(--color-heading)] max-w-[300px] truncate">{q.title}</TableCell>
                                    <TableCell>
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                                            {QUESTION_TYPE_LABELS[q.type]}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${DIFFICULTY_COLORS[q.difficulty]}`}>
                                            {DIFFICULTY_LABELS[q.difficulty]}
                                        </span>
                                    </TableCell>
                                    <TableCell>{q.defaultMarks}</TableCell>
                                    <TableCell className="text-[var(--color-text-secondary)]">{q.topic || "—"}</TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button size="sm" variant="neutral" onClick={() => setViewQuestion(q)} className="h-8 text-xs">
                                                <Eye className="w-3.5 h-3.5 mr-1" /> View
                                            </Button>
                                            <Button size="sm" variant="neutral" onClick={() => openEdit(q)} className="h-8 text-xs">
                                                Edit
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant={q.is_active === false ? "primary" : "danger"}
                                                onClick={() => toggleDeactivate(q)}
                                                className="h-8 text-xs"
                                            >
                                                {q.is_active === false ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                    <Button size="sm" variant="neutral" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                        <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <span className="text-sm text-[var(--color-text-secondary)]">
                        Page {page} of {totalPages}
                    </span>
                    <Button size="sm" variant="neutral" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                        <ChevronRight className="w-4 h-4" />
                    </Button>
                </div>
            )}

            {/* View Modal */}
            {viewQuestion && (
                <Modal isOpen={!!viewQuestion} onClose={() => setViewQuestion(null)} title="Question Details" className="max-w-2xl">
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Type</span>
                                <span className="text-[var(--color-body)] font-medium">{QUESTION_TYPE_LABELS[viewQuestion.type]}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Difficulty</span>
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${DIFFICULTY_COLORS[viewQuestion.difficulty]}`}>
                                    {DIFFICULTY_LABELS[viewQuestion.difficulty]}
                                </span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Marks</span>
                                <span className="text-[var(--color-body)]">{viewQuestion.defaultMarks}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Topic</span>
                                <span className="text-[var(--color-body)]">{viewQuestion.topic || "—"}</span>
                            </div>
                        </div>
                        <div className="border-t border-[var(--color-glass-border)] pt-4">
                            <span className="block text-sm text-[var(--color-text-secondary)] mb-1">Title</span>
                            <p className="text-sm text-[var(--color-heading)] font-medium">{viewQuestion.title}</p>
                        </div>
                        {viewQuestion.description && (
                            <div>
                                <span className="block text-sm text-[var(--color-text-secondary)] mb-1">Description</span>
                                <p className="text-sm text-[var(--color-body)]">{viewQuestion.description}</p>
                            </div>
                        )}
                        {viewQuestion.type === "mcq" && viewQuestion.options && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <span className="block text-sm text-[var(--color-text-secondary)] mb-2">Options</span>
                                <div className="space-y-2">
                                    {viewQuestion.options.map((opt, i) => (
                                        <div key={i} className={`flex items-center gap-2 p-2.5 rounded-lg text-sm ${opt.isCorrect ? "bg-green-500/10 border border-green-500/20 text-green-400" : "bg-[var(--color-background)] text-[var(--color-body)]"}`}>
                                            <span className="font-medium">{String.fromCharCode(65 + i)}.</span>
                                            <span>{opt.text}</span>
                                            {opt.isCorrect && <span className="ml-auto text-xs font-medium">✓ Correct</span>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {viewQuestion.starterCode && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <span className="block text-sm text-[var(--color-text-secondary)] mb-2">Code</span>
                                <pre className="p-3 rounded-lg bg-[var(--color-background)] text-xs text-[var(--color-body)] overflow-x-auto font-mono">{viewQuestion.starterCode}</pre>
                            </div>
                        )}
                        {viewQuestion.tags && viewQuestion.tags.length > 0 && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <span className="block text-sm text-[var(--color-text-secondary)] mb-2">Tags</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {viewQuestion.tags.map((tag, i) => (
                                        <span key={i} className="px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </Modal>
            )}

            {/* Create/Edit Form Modal */}
            {showForm && (
                <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-8 bg-black/60 backdrop-blur-sm overflow-y-auto">
                    <div className="glass-modal w-full max-w-3xl p-8 relative animate-in fade-in zoom-in-95 duration-200 my-8">
                        <button onClick={() => setShowForm(false)} className="absolute right-4 top-4 hover:text-white text-[var(--color-text-secondary)] z-10">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                        <h2 className="text-xl font-bold text-[var(--color-heading)] mb-6">
                            {editingQuestion ? "Edit Question" : "Create New Question"}
                        </h2>
                        <form onSubmit={submitQuestion} className="space-y-6">
                            {/* Common Fields */}
                            <div className="grid grid-cols-2 gap-4">
                                <FormField label="Question Type" required className="col-span-1">
                                    <SelectInput
                                        value={form.type}
                                        onChange={(e) => updateForm({ type: e.target.value as OrgQuestionType })}
                                        options={QUESTION_TYPE_OPTIONS}
                                    />
                                </FormField>
                                <FormField label="Difficulty" required>
                                    <SelectInput
                                        value={form.difficulty}
                                        onChange={(e) => updateForm({ difficulty: e.target.value as Difficulty })}
                                        options={DIFFICULTY_OPTIONS}
                                    />
                                </FormField>
                            </div>

                            <FormField label="Title" required>
                                <TextInput
                                    value={form.title}
                                    onChange={(e) => updateForm({ title: e.target.value })}
                                    placeholder="Enter question title"
                                />
                            </FormField>

                            <FormField label="Description">
                                <TextArea
                                    value={form.description || ""}
                                    onChange={(e) => updateForm({ description: e.target.value })}
                                    placeholder="Optional detailed question text"
                                    rows={3}
                                />
                            </FormField>

                            <div className="grid grid-cols-3 gap-4">
                                <FormField label="Subject">
                                    <SelectInput
                                        value={form.subjectId || ""}
                                        onChange={(e) => updateForm({ subjectId: e.target.value || undefined })}
                                        options={[{ value: "", label: "Select subject" }, ...subjectOptions]}
                                    />
                                </FormField>
                                <FormField label="Topic">
                                    <TextInput
                                        value={form.topic || ""}
                                        onChange={(e) => updateForm({ topic: e.target.value })}
                                        placeholder="e.g. Sorting"
                                    />
                                </FormField>
                                <FormField label="Marks">
                                    <TextInput
                                        type="number"
                                        min={0}
                                        value={form.defaultMarks}
                                        onChange={(e) => updateForm({ defaultMarks: Number(e.target.value) })}
                                    />
                                </FormField>
                            </div>

                            <div className="grid grid-cols-3 gap-4">
                                <FormField label="Negative Marking">
                                    <SelectInput
                                        value={form.negativeMarkingType || "none"}
                                        onChange={(e) => updateForm({ negativeMarkingType: e.target.value as NegMarkingType })}
                                        options={NEG_MARKING_OPTIONS}
                                    />
                                </FormField>
                                {form.negativeMarkingType !== "none" && (
                                    <FormField label="Negative Marks">
                                        <TextInput
                                            type="number"
                                            min={0}
                                            step={0.25}
                                            value={form.negativeMarks || 0}
                                            onChange={(e) => updateForm({ negativeMarks: Number(e.target.value) })}
                                        />
                                    </FormField>
                                )}
                            </div>

                            <FormField label="Tags">
                                <TagsInput tags={form.tags || []} onChange={(tags) => updateForm({ tags })} />
                            </FormField>

                            <Toggle
                                checked={form.isReusable ?? true}
                                onChange={(v) => updateForm({ isReusable: v })}
                                label="Reusable"
                                description="Can be used in random question selection"
                            />

                            {/* ─── Type-Specific Sections ─── */}
                            <div className="border-t border-[var(--color-glass-border)] pt-6">
                                <h3 className="text-lg font-semibold text-[var(--color-heading)] mb-4">
                                    {QUESTION_TYPE_LABELS[form.type]} Settings
                                </h3>

                                {/* MCQ */}
                                {form.type === "mcq" && (
                                    <div className="space-y-4">
                                        <Toggle
                                            checked={form.allowMultipleCorrect || false}
                                            onChange={(v) => updateForm({ allowMultipleCorrect: v })}
                                            label="Allow multiple correct answers"
                                        />
                                        <McqOptionsBuilder
                                            options={form.options || []}
                                            onChange={(options) => updateForm({ options })}
                                            allowMultiple={form.allowMultipleCorrect || false}
                                        />
                                        <FormField label="Explanation" description="Shown to students after submission">
                                            <TextArea
                                                value={form.explanation || ""}
                                                onChange={(e) => updateForm({ explanation: e.target.value })}
                                                placeholder="Explain why the correct answer is correct"
                                                rows={3}
                                            />
                                        </FormField>
                                    </div>
                                )}

                                {/* Coding */}
                                {form.type === "coding" && (
                                    <div className="space-y-4">
                                        <FormField label="Language" required>
                                            <SelectInput
                                                value={form.language || "javascript"}
                                                onChange={(e) => updateForm({ language: e.target.value })}
                                                options={LANGUAGE_OPTIONS}
                                            />
                                        </FormField>
                                        <FormField label="Starter Code">
                                            <TextArea
                                                value={form.starterCode || ""}
                                                onChange={(e) => updateForm({ starterCode: e.target.value })}
                                                placeholder="function solve() {\n  // your code\n}"
                                                rows={6}
                                                className="font-mono text-xs"
                                            />
                                        </FormField>
                                        <FormField label="Solution Code">
                                            <TextArea
                                                value={form.solutionCode || ""}
                                                onChange={(e) => updateForm({ solutionCode: e.target.value })}
                                                placeholder="Reference solution"
                                                rows={6}
                                                className="font-mono text-xs"
                                            />
                                        </FormField>
                                        <TestCasesBuilder
                                            testCases={form.testCases || []}
                                            onChange={(testCases) => updateForm({ testCases })}
                                        />
                                        <FormField label="Hints" description="One per line">
                                            <TextArea
                                                value={(form.hints || []).join("\n")}
                                                onChange={(e) => updateForm({ hints: e.target.value.split("\n").filter(Boolean) })}
                                                placeholder="Think about using array methods"
                                                rows={3}
                                            />
                                        </FormField>
                                    </div>
                                )}

                                {/* Short Descriptive */}
                                {form.type === "short_descriptive" && (
                                    <div className="space-y-4">
                                        <FormField label="Expected Answer">
                                            <TextArea
                                                value={form.expectedAnswer || ""}
                                                onChange={(e) => updateForm({ expectedAnswer: e.target.value })}
                                                placeholder="Model answer text"
                                                rows={3}
                                            />
                                        </FormField>
                                        <div className="grid grid-cols-2 gap-4">
                                            <FormField label="Word Limit">
                                                <TextInput
                                                    type="number"
                                                    min={10}
                                                    value={form.wordLimit || 100}
                                                    onChange={(e) => updateForm({ wordLimit: Number(e.target.value) })}
                                                />
                                            </FormField>
                                            <FormField label="Evaluation Type">
                                                <SelectInput
                                                    value={form.evalType || "manual"}
                                                    onChange={(e) => updateForm({ evalType: e.target.value as EvalType })}
                                                    options={EVAL_TYPE_OPTIONS}
                                                />
                                            </FormField>
                                        </div>
                                    </div>
                                )}

                                {/* Long Descriptive */}
                                {form.type === "long_descriptive" && (
                                    <div className="space-y-4">
                                        <FormField label="Rubric" description="Grading criteria for manual evaluation">
                                            <TextArea
                                                value={form.rubric || ""}
                                                onChange={(e) => updateForm({ rubric: e.target.value })}
                                                placeholder="5 marks for listing differences. 3 marks for use cases..."
                                                rows={4}
                                            />
                                        </FormField>
                                        <div className="grid grid-cols-2 gap-4">
                                            <FormField label="Word Limit">
                                                <TextInput
                                                    type="number"
                                                    min={10}
                                                    value={form.wordLimit || 500}
                                                    onChange={(e) => updateForm({ wordLimit: Number(e.target.value) })}
                                                />
                                            </FormField>
                                            <FormField label="Evaluation Type">
                                                <SelectInput
                                                    value={form.evalType || "manual"}
                                                    onChange={(e) => updateForm({ evalType: e.target.value as EvalType })}
                                                    options={EVAL_TYPE_OPTIONS}
                                                />
                                            </FormField>
                                        </div>
                                    </div>
                                )}

                                {/* Output Based */}
                                {form.type === "output_based" && (
                                    <div className="space-y-4">
                                        <FormField label="Language" required>
                                            <SelectInput
                                                value={form.language || "python"}
                                                onChange={(e) => updateForm({ language: e.target.value })}
                                                options={LANGUAGE_OPTIONS}
                                            />
                                        </FormField>
                                        <FormField label="Code Snippet" required>
                                            <TextArea
                                                value={form.starterCode || ""}
                                                onChange={(e) => updateForm({ starterCode: e.target.value })}
                                                placeholder='for i in range(3):\n    print(i * 2, end=" ")'
                                                rows={6}
                                                className="font-mono text-xs"
                                            />
                                        </FormField>
                                        <FormField label="Expected Output" required>
                                            <TextInput
                                                value={form.expectedOutput || ""}
                                                onChange={(e) => updateForm({ expectedOutput: e.target.value })}
                                                placeholder="0 2 4"
                                            />
                                        </FormField>
                                    </div>
                                )}

                                {/* Debugging */}
                                {form.type === "debugging" && (
                                    <div className="space-y-4">
                                        <FormField label="Language" required>
                                            <SelectInput
                                                value={form.language || "javascript"}
                                                onChange={(e) => updateForm({ language: e.target.value })}
                                                options={LANGUAGE_OPTIONS}
                                            />
                                        </FormField>
                                        <FormField label="Buggy Code" required description="Code with the bug(s) for students to find">
                                            <TextArea
                                                value={form.starterCode || ""}
                                                onChange={(e) => updateForm({ starterCode: e.target.value })}
                                                placeholder="Paste the buggy code here"
                                                rows={6}
                                                className="font-mono text-xs"
                                            />
                                        </FormField>
                                        <FormField label="Solution Code" description="The corrected version">
                                            <TextArea
                                                value={form.solutionCode || ""}
                                                onChange={(e) => updateForm({ solutionCode: e.target.value })}
                                                placeholder="Paste the fixed code here"
                                                rows={6}
                                                className="font-mono text-xs"
                                            />
                                        </FormField>
                                    </div>
                                )}

                                {/* SQL Query */}
                                {form.type === "sql_query" && (
                                    <div className="space-y-4">
                                        <FormField label="Starter Code">
                                            <TextArea
                                                value={form.starterCode || ""}
                                                onChange={(e) => updateForm({ starterCode: e.target.value })}
                                                placeholder="-- Write your SQL query here"
                                                rows={4}
                                                className="font-mono text-xs"
                                            />
                                        </FormField>
                                        <FormField label="Expected Output">
                                            <TextInput
                                                value={form.expectedOutput || ""}
                                                onChange={(e) => updateForm({ expectedOutput: e.target.value })}
                                                placeholder="customer_name | total_value"
                                            />
                                        </FormField>
                                        <TestCasesBuilder
                                            testCases={form.testCases || []}
                                            onChange={(testCases) => updateForm({ testCases })}
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Submit */}
                            <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-glass-border)]">
                                <Button type="button" variant="neutral" onClick={() => setShowForm(false)}>Cancel</Button>
                                <Button type="submit" disabled={submitting}>
                                    {submitting ? "Saving..." : editingQuestion ? "Update Question" : "Create Question"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Bulk Upload Modal */}
            {showBulkUpload && (
                <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-8 bg-black/60 backdrop-blur-sm overflow-y-auto">
                    <div className="glass-modal w-full max-w-2xl p-8 relative animate-in fade-in zoom-in-95 duration-200 my-8">
                        <button onClick={() => setShowBulkUpload(false)} className="absolute right-4 top-4 hover:text-white text-[var(--color-text-secondary)] z-10">
                            <X className="w-5 h-5" />
                        </button>
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/10 flex items-center justify-center">
                                <FileSpreadsheet className="w-5 h-5 text-[var(--color-primary)]" />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-[var(--color-heading)]">Bulk Upload MCQs</h2>
                                <p className="text-xs text-[var(--color-text-secondary)]">Upload up to 500 MCQ questions via CSV (max 5 MB)</p>
                            </div>
                        </div>

                        {/* Subject Selector */}
                        <div className="space-y-5">
                            <FormField label="Subject" description="Applied to all uploaded questions">
                                <SelectInput
                                    value={bulkSubjectId}
                                    onChange={(e) => setBulkSubjectId(e.target.value)}
                                    options={[{ value: "", label: "— No subject —" }, ...subjectOptions]}
                                />
                            </FormField>

                            {/* File Drop Zone */}
                            <div>
                                <label className="text-sm font-medium text-[var(--color-body)] mb-1.5 block">CSV File <span className="text-red-400">*</span></label>
                                <div
                                    onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                                    onDragLeave={() => setDragOver(false)}
                                    onDrop={handleFileDrop}
                                    className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200 cursor-pointer ${dragOver
                                        ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5"
                                        : bulkFile
                                            ? "border-green-500/40 bg-green-500/5"
                                            : "border-[var(--color-neutral-border)] hover:border-[var(--color-primary)]/50"
                                        }`}
                                    onClick={() => document.getElementById("bulk-csv-input")?.click()}
                                >
                                    <input
                                        id="bulk-csv-input"
                                        type="file"
                                        accept=".csv"
                                        className="hidden"
                                        onChange={handleFileSelect}
                                    />
                                    {bulkFile ? (
                                        <div className="flex items-center justify-center gap-3">
                                            <FileSpreadsheet className="w-8 h-8 text-green-400" />
                                            <div className="text-left">
                                                <p className="text-sm font-medium text-[var(--color-heading)]">{bulkFile.name}</p>
                                                <p className="text-xs text-[var(--color-text-secondary)]">{(bulkFile.size / 1024).toFixed(1)} KB</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setBulkFile(null); setBulkResults(null) }}
                                                className="ml-2 p-1 rounded-lg hover:bg-red-500/10 text-[var(--color-text-secondary)] hover:text-red-400 transition-colors"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            <Upload className="w-8 h-8 mx-auto text-[var(--color-text-secondary)]" />
                                            <p className="text-sm text-[var(--color-text-secondary)]">
                                                <span className="text-[var(--color-primary)] font-medium">Click to browse</span> or drag and drop
                                            </p>
                                            <p className="text-xs text-[var(--color-text-secondary)]/60">CSV files only</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Download Sample */}
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/bulk-upload/sample`, {
                                            headers: { Authorization: `Bearer ${token}` },
                                        })
                                        if (!res.ok) { toast.error("Failed to download sample"); return }
                                        const blob = await res.blob()
                                        const url = URL.createObjectURL(blob)
                                        const a = document.createElement("a")
                                        a.href = url
                                        a.download = "mcq_bulk_upload_sample.csv"
                                        document.body.appendChild(a)
                                        a.click()
                                        a.remove()
                                        URL.revokeObjectURL(url)
                                    } catch {
                                        toast.error("Error downloading sample CSV")
                                    }
                                }}
                                className="inline-flex items-center gap-2 text-xs text-[var(--color-primary)] hover:underline"
                            >
                                <Download className="w-3.5 h-3.5" /> Download sample CSV template
                            </button>

                            {/* Upload Button */}
                            <div className="flex justify-end gap-3 pt-2 border-t border-[var(--color-glass-border)]">
                                <Button type="button" variant="neutral" onClick={() => setShowBulkUpload(false)}>Cancel</Button>
                                <Button
                                    onClick={handleBulkUpload}
                                    disabled={!bulkFile || bulkUploading}
                                >
                                    {bulkUploading ? (
                                        <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" /> Uploading...</>
                                    ) : (
                                        <><Upload className="w-4 h-4 mr-2" /> Upload CSV</>
                                    )}
                                </Button>
                            </div>

                            {/* Results */}
                            {bulkSummary && (
                                <div className="space-y-4 pt-4 border-t border-[var(--color-glass-border)]">
                                    {/* Summary Cards */}
                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="rounded-xl p-3 bg-[var(--color-background)] border border-[var(--color-neutral-border)] text-center">
                                            <p className="text-2xl font-bold text-[var(--color-heading)]">{bulkSummary.total}</p>
                                            <p className="text-xs text-[var(--color-text-secondary)]">Total Rows</p>
                                        </div>
                                        <div className="rounded-xl p-3 bg-green-500/5 border border-green-500/20 text-center">
                                            <p className="text-2xl font-bold text-green-400">{bulkSummary.success}</p>
                                            <p className="text-xs text-green-400/70">Succeeded</p>
                                        </div>
                                        <div className="rounded-xl p-3 bg-red-500/5 border border-red-500/20 text-center">
                                            <p className="text-2xl font-bold text-red-400">{bulkSummary.failed}</p>
                                            <p className="text-xs text-red-400/70">Failed</p>
                                        </div>
                                    </div>

                                    {/* Per-row Results Table */}
                                    {bulkResults && bulkResults.length > 0 && (
                                        <div className="max-h-64 overflow-y-auto rounded-xl border border-[var(--color-neutral-border)]">
                                            <table className="w-full text-xs">
                                                <thead className="sticky top-0 bg-[var(--color-neutral)] border-b border-[var(--color-neutral-border)]">
                                                    <tr>
                                                        <th className="text-left px-3 py-2 text-[var(--color-text-secondary)] font-medium">Row</th>
                                                        <th className="text-left px-3 py-2 text-[var(--color-text-secondary)] font-medium">Title</th>
                                                        <th className="text-left px-3 py-2 text-[var(--color-text-secondary)] font-medium">Status</th>
                                                        <th className="text-left px-3 py-2 text-[var(--color-text-secondary)] font-medium">Details</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {bulkResults.map((r, i) => (
                                                        <tr key={i} className="border-b border-[var(--color-neutral-border)]/50 last:border-0">
                                                            <td className="px-3 py-2 text-[var(--color-body)] tabular-nums">{r.row}</td>
                                                            <td className="px-3 py-2 text-[var(--color-body)] max-w-[180px] truncate">{r.title || "—"}</td>
                                                            <td className="px-3 py-2">
                                                                {r.status === "success" ? (
                                                                    <span className="inline-flex items-center gap-1 text-green-400"><CheckCircle2 className="w-3.5 h-3.5" /> OK</span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-1 text-red-400"><XCircle className="w-3.5 h-3.5" /> Fail</span>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2 text-[var(--color-text-secondary)] max-w-[200px] truncate">{r.error || "—"}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
