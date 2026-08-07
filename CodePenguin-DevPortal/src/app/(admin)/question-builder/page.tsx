"use client"

import { useEffect, useState, useCallback } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/Button"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import {
    Plus, Search, CheckCircle2, XCircle, AlertTriangle,
    Loader2, Sparkles, BookOpen, ScrollText,
    Clock, Eye, Trash2, ArrowUpDown, ArrowUp, ArrowDown
} from "lucide-react"

// ── Types ────────────────────────────────────────────────────────────────────

interface Question {
    id: string
    title: string
    difficulty: string
    validation_status: string
    tags: string[]
    created_at: string
    default_marks: number
    source_lc_id: number | null
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const DIFFICULTY_STYLES: Record<string, string> = {
    easy:   "bg-green-500/15 text-green-400 border border-green-500/20",
    medium: "bg-yellow-500/15 text-yellow-400 border border-yellow-500/20",
    hard:   "bg-red-500/15 text-red-400 border border-red-500/20",
}

const STATUS_CONFIG: Record<string, { label: string; icon: React.ReactNode; cls: string }> = {
    validated:  { label: "Validated",  icon: <CheckCircle2 className="w-3.5 h-3.5" />, cls: "bg-green-500/10 text-green-400 border border-green-500/20"  },
    needs_fix:  { label: "Needs Fix",  icon: <AlertTriangle className="w-3.5 h-3.5" />, cls: "bg-yellow-500/10 text-yellow-400 border border-yellow-500/20" },
    validating: { label: "Validating", icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, cls: "bg-blue-500/10 text-blue-400 border border-blue-500/20" },
    draft:      { label: "Draft",      icon: <Clock className="w-3.5 h-3.5" />, cls: "bg-[var(--color-neutral-border)]/50 text-[var(--color-text-secondary)] border border-[var(--color-neutral-border)]" },
}

function StatusBadge({ status }: { status: string }) {
    const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.draft
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${cfg.cls}`}>
            {cfg.icon} {cfg.label}
        </span>
    )
}

function DifficultyBadge({ difficulty }: { difficulty: string }) {
    return (
        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${DIFFICULTY_STYLES[difficulty] || "bg-[var(--color-neutral-border)]/50 text-[var(--color-text-secondary)]"}`}>
            {difficulty}
        </span>
    )
}

function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
}

// ── Main ─────────────────────────────────────────────────────────────────────

export default function QuestionBuilderDashboard() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const token = getToken()

    // Read initial state from URL — survives refresh
    const [questions, setQuestions] = useState<Question[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState(searchParams.get("search") || "")
    const [difficultyFilter, setDifficultyFilter] = useState(searchParams.get("difficulty") || "")
    const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "")
    const [page, setPage] = useState(parseInt(searchParams.get("page") || "1", 10))
    const [sortBy, setSortBy] = useState(searchParams.get("sortBy") || "created_at")
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">(searchParams.get("sortOrder") === "desc" ? "desc" : "asc")
    const [totalPages, setTotalPages] = useState(1)
    const [total, setTotal] = useState(0)
    const [statusCounts, setStatusCounts] = useState({ validated: 0, needs_fix: 0, draft: 0, validating: 0 })
    const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null)
    const [deleteConfirm, setDeleteConfirm] = useState("")
    const [deleting, setDeleting] = useState(false)

    // Push current filters + page + sort into the URL so refresh preserves state
    const pushUrl = useCallback((updates: { page?: number; search?: string; difficulty?: string; status?: string; sortBy?: string; sortOrder?: string }) => {
        const p = new URLSearchParams()
        const s   = updates.search     ?? search
        const d   = updates.difficulty ?? difficultyFilter
        const st  = updates.status     ?? statusFilter
        const pg  = updates.page       ?? page
        const sb  = updates.sortBy     ?? sortBy
        const so  = updates.sortOrder  ?? sortOrder
        if (pg > 1)                  p.set("page", String(pg))
        if (s)                       p.set("search", s)
        if (d)                       p.set("difficulty", d)
        if (st)                      p.set("status", st)
        if (sb !== "created_at")     p.set("sortBy", sb)
        if (so !== "asc")            p.set("sortOrder", so)
        router.replace(`/question-builder${p.toString() ? "?" + p.toString() : ""}`, { scroll: false })
    }, [router, search, difficultyFilter, statusFilter, page, sortBy, sortOrder])

    const fetchQuestions = useCallback(async () => {
        setLoading(true)
        try {
            const params = new URLSearchParams({
                type: "coding",
                page: String(page),
                limit: "15",
                sortBy,
                sortOrder,
                ...(search           ? { search }                          : {}),
                ...(difficultyFilter ? { difficulty: difficultyFilter }    : {}),
                ...(statusFilter     ? { validation_status: statusFilter } : {}),
            })
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank?${params}`, {
                headers: { Authorization: `Bearer ${token}` }
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.message)
            setQuestions(data.questions || [])
            setTotalPages(data.pagination?.totalPages || 1)
            setTotal(data.pagination?.totalCount || data.pagination?.total || 0)
            if (data.statusCounts) setStatusCounts(data.statusCounts)
        } catch (err) {
            toast.error("Failed to load questions")
        } finally {
            setLoading(false)
        }
    }, [token, page, search, difficultyFilter, statusFilter, sortBy, sortOrder])

    useEffect(() => { fetchQuestions() }, [fetchQuestions])

    const handleNewQuestion = () => {
        sessionStorage.removeItem("qb_question")
        router.push("/question-builder/new")
    }

    const handleSearch = (val: string) => {
        setSearch(val)
        setPage(1)
        pushUrl({ search: val, page: 1 })
    }

    const handleDifficulty = (val: string) => {
        setDifficultyFilter(val)
        setPage(1)
        pushUrl({ difficulty: val, page: 1 })
    }

    const handleStatus = (val: string) => {
        setStatusFilter(val)
        setPage(1)
        pushUrl({ status: val, page: 1 })
    }

    const handleSort = (field: string) => {
        // Clicking the active field toggles asc/desc; clicking a new field defaults to asc
        const newOrder = field === sortBy ? (sortOrder === "asc" ? "desc" : "asc") : "asc"
        setSortBy(field)
        setSortOrder(newOrder)
        setPage(1)
        pushUrl({ sortBy: field, sortOrder: newOrder, page: 1 })
    }

    const handleDelete = async () => {
        if (!deleteTarget || deleteConfirm !== "delete") return
        setDeleting(true)
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/${deleteTarget.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.message)
            toast.success(`"${deleteTarget.title}" permanently deleted`)
            setDeleteTarget(null)
            setDeleteConfirm("")
            fetchQuestions()
        } catch (err: any) {
            toast.error(err.message || "Failed to delete question")
        } finally {
            setDeleting(false)
        }
    }

    const handlePrev = () => {
        const p = Math.max(1, page - 1)
        setPage(p)
        pushUrl({ page: p })
    }

    const handleNext = () => {
        const p = Math.min(totalPages, page + 1)
        setPage(p)
        pushUrl({ page: p })
    }

    // ── Stats ─────
    // statusCounts comes from the server so they're always global (not page-scoped)

    // ── Delete confirmation modal ─────────────────────────────────────────────
    const DeleteModal = deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => { setDeleteTarget(null); setDeleteConfirm("") }}>
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

            {/* Modal */}
            <div
                className="relative w-full max-w-md glass-card border border-red-500/30 rounded-2xl p-6 shadow-2xl"
                onClick={e => e.stopPropagation()}
            >
                {/* Icon */}
                <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 mb-4">
                    <Trash2 className="w-5 h-5 text-red-400" />
                </div>

                <h2 className="text-lg font-bold text-[var(--color-heading)] mb-1">Delete Question?</h2>
                <p className="text-sm text-[var(--color-text-secondary)] mb-1">
                    This will <span className="text-red-400 font-semibold">permanently delete</span> the question and all its test cases.
                    This action <span className="font-semibold">cannot be undone</span>.
                </p>
                <p className="text-xs font-medium text-[var(--color-body)] mb-4 px-3 py-2 rounded-lg bg-[var(--color-primary)]/5 border border-[var(--color-glass-border)] truncate">
                    &ldquo;{deleteTarget.title}&rdquo;
                </p>

                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                    Type <span className="text-red-400 font-bold">delete</span> to confirm
                </label>
                <input
                    autoFocus
                    type="text"
                    value={deleteConfirm}
                    onChange={e => setDeleteConfirm(e.target.value.toLowerCase())}
                    onKeyDown={e => e.key === "Enter" && deleteConfirm === "delete" && handleDelete()}
                    placeholder="delete"
                    className="w-full px-4 py-2.5 text-sm rounded-xl border bg-[var(--color-background)] text-[var(--color-body)] placeholder:text-[var(--color-text-secondary)] focus:outline-none transition-all mb-4"
                    style={{
                        borderColor: deleteConfirm === "delete" ? "rgb(239 68 68 / 0.6)" : "var(--color-neutral-border)",
                        boxShadow: deleteConfirm === "delete" ? "0 0 0 3px rgb(239 68 68 / 0.15)" : "none",
                    }}
                />

                <div className="flex gap-3">
                    <button
                        onClick={() => { setDeleteTarget(null); setDeleteConfirm("") }}
                        className="flex-1 py-2.5 text-sm font-semibold rounded-xl border border-[var(--color-neutral-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-primary)]/5 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleDelete}
                        disabled={deleteConfirm !== "delete" || deleting}
                        className="flex-1 py-2.5 text-sm font-semibold rounded-xl bg-red-500 text-white transition-all disabled:opacity-30 disabled:cursor-not-allowed hover:bg-red-600 flex items-center justify-center gap-2"
                    >
                        {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        {deleting ? "Deleting…" : "Delete Forever"}
                    </button>
                </div>
            </div>
        </div>
    ) : null


    return (
        <div className="space-y-6">
            {DeleteModal}
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-2xl bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/20">
                        <Sparkles className="w-6 h-6 text-[var(--color-primary)]" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-[var(--color-heading)]">Question Builder</h1>
                        <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                            AI-powered coding question authoring — URL, screenshot, or text
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="neutral" onClick={() => router.push("/question-builder/logs")}>
                        <ScrollText className="w-4 h-4 mr-2" /> Validation Logs
                    </Button>
                    <Button onClick={handleNewQuestion}>
                        <Plus className="w-4 h-4 mr-2" /> New Question
                    </Button>
                </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-4 gap-4">
                {[
                    { label: "Total Questions", value: total, icon: <BookOpen className="w-5 h-5" />, color: "text-[var(--color-primary)]" },
                    { label: "Validated",  value: statusCounts.validated,  icon: <CheckCircle2 className="w-5 h-5" />, color: "text-green-400" },
                    { label: "Needs Fix",  value: statusCounts.needs_fix,  icon: <AlertTriangle className="w-5 h-5" />, color: "text-yellow-400" },
                    { label: "Draft",      value: statusCounts.draft,      icon: <Clock className="w-5 h-5" />, color: "text-[var(--color-text-secondary)]" },
                ].map(stat => (
                    <div key={stat.label} className="glass-card p-4 flex items-center gap-4">
                        <div className={`${stat.color} opacity-80`}>{stat.icon}</div>
                        <div>
                            <p className="text-2xl font-bold text-[var(--color-heading)]">{stat.value}</p>
                            <p className="text-xs text-[var(--color-text-secondary)]">{stat.label}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* Filter bar */}
            <div className="glass-card p-4 flex items-center gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
                    <input
                        type="text"
                        placeholder="Search by title or tag..."
                        value={search}
                        onChange={e => handleSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                    />
                </div>
                <select
                    value={difficultyFilter}
                    onChange={e => handleDifficulty(e.target.value)}
                    className="px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                >
                    <option value="">All Difficulties</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                </select>
                <select
                    value={statusFilter}
                    onChange={e => handleStatus(e.target.value)}
                    className="px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                >
                    <option value="">All Statuses</option>
                    <option value="validated">Validated</option>
                    <option value="needs_fix">Needs Fix</option>
                    <option value="draft">Draft</option>
                </select>

                {/* Sort toggle */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)]">
                    <button
                        onClick={() => handleSort("created_at")}
                        title="Sort by date added"
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            sortBy === "created_at"
                                ? "bg-[var(--color-primary)] text-white shadow-sm"
                                : "text-[var(--color-text-secondary)] hover:text-[var(--color-body)] hover:bg-[var(--color-primary)]/5"
                        }`}
                    >
                        {sortBy === "created_at"
                            ? (sortOrder === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)
                            : <ArrowUpDown className="w-3 h-3" />}
                        Date
                    </button>
                    <button
                        onClick={() => handleSort("source_lc_id")}
                        title="Sort by LeetCode number"
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            sortBy === "source_lc_id"
                                ? "bg-teal-500 text-white shadow-sm"
                                : "text-[var(--color-text-secondary)] hover:text-[var(--color-body)] hover:bg-teal-500/5"
                        }`}
                    >
                        {sortBy === "source_lc_id"
                            ? (sortOrder === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)
                            : <ArrowUpDown className="w-3 h-3" />}
                        LC #
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-20 gap-3">
                        <Loader2 className="w-5 h-5 animate-spin text-[var(--color-primary)]" />
                        <span className="text-sm text-[var(--color-text-secondary)]">Loading questions...</span>
                    </div>
                ) : questions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <div className="p-4 rounded-2xl bg-[var(--color-primary)]/10">
                            <Sparkles className="w-8 h-8 text-[var(--color-primary)]" />
                        </div>
                        <div className="text-center">
                            <p className="text-base font-semibold text-[var(--color-heading)]">No coding questions yet</p>
                            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                                Create your first question from a URL, screenshot, or raw text
                            </p>
                        </div>
                        <Button onClick={handleNewQuestion}>
                            <Plus className="w-4 h-4 mr-2" /> New Question
                        </Button>
                    </div>
                ) : (
                    <>
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[var(--color-glass-border)]">
                                    <th className="px-6 py-4 text-left text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Title</th>
                                    <th className="px-4 py-4 text-left text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Difficulty</th>
                                    <th className="px-4 py-4 text-left text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Status</th>
                                    <th className="px-4 py-4 text-left text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Tags</th>
                                    <th className="px-4 py-4 text-left text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Created</th>
                                    <th className="px-4 py-4 text-right text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--color-glass-border)]">
                                {questions.map((q, i) => (
                                    <tr
                                        key={q.id}
                                        className={`hover:bg-[var(--color-primary)]/3 transition-colors cursor-pointer ${i % 2 === 0 ? "" : "bg-white/[0.015]"}`}
                                        onClick={() => router.push(`/question-builder/preview?id=${q.id}`)}
                                    >
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <p className="font-medium text-[var(--color-body)] truncate max-w-xs">{q.title}</p>
                                                {q.source_lc_id && (
                                                    <span className="shrink-0 px-1.5 py-0.5 text-[9px] font-bold rounded bg-teal-500/15 text-teal-400 border border-teal-500/20 tracking-wide">
                                                        LC #{q.source_lc_id}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">{q.default_marks} marks</p>
                                        </td>
                                        <td className="px-4 py-4"><DifficultyBadge difficulty={q.difficulty} /></td>
                                        <td className="px-4 py-4"><StatusBadge status={q.validation_status || "draft"} /></td>
                                        <td className="px-4 py-4">
                                            <div className="flex gap-1 flex-wrap max-w-[180px]">
                                                {(q.tags || []).slice(0, 3).map(tag => (
                                                    <span key={tag} className="px-2 py-0.5 text-[10px] rounded-md bg-[var(--color-primary)]/10 text-[var(--color-primary)]">{tag}</span>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 text-xs text-[var(--color-text-secondary)] whitespace-nowrap">
                                            {formatDate(q.created_at)}
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
                                                <button
                                                    onClick={() => router.push(`/question-builder/preview?id=${q.id}`)}
                                                    className="p-1.5 rounded-lg hover:bg-[var(--color-primary)]/10 text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition-colors"
                                                    title="View / Edit"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => { setDeleteTarget({ id: q.id, title: q.title }); setDeleteConfirm("") }}
                                                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-[var(--color-text-secondary)] hover:text-red-400 transition-colors"
                                                    title="Delete permanently"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {/* Pagination */}
                        {totalPages > 1 && (
                            <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--color-glass-border)]">
                                <p className="text-xs text-[var(--color-text-secondary)]">
                                    Page {page} of {totalPages} · {total} total
                                </p>
                                <div className="flex gap-2">
                                    <Button variant="neutral" onClick={handlePrev} disabled={page === 1}>
                                        Previous
                                    </Button>
                                    <Button variant="neutral" onClick={handleNext} disabled={page === totalPages}>
                                        Next
                                    </Button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
