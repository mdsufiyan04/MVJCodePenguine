"use client"
import { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { TextInput, SelectInput } from "@/components/ui/FormField"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import { Plus, Search, ChevronLeft, ChevronRight, Calendar, Clock, Edit3, Trash2 } from "lucide-react"
import {
    AssessmentStatus,
    STATUS_COLORS,
} from "@/lib/types"

const STATUS_OPTIONS = [
    { value: "", label: "All Statuses" },
    { value: "draft", label: "Draft" },
    { value: "scheduled", label: "Scheduled" },
    { value: "active", label: "Active" },
    { value: "closed", label: "Closed" },
    { value: "archived", label: "Archived" },
]

export default function AssessmentsPage() {
    const router = useRouter()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [assessments, setAssessments] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [statusFilter, setStatusFilter] = useState("")
    const [search, setSearch] = useState("")

    const token = getToken()

    const fetchAssessments = useCallback(async () => {
        if (!token) return
        setLoading(true)
        try {
            const params = new URLSearchParams({ page: String(page), limit: "20" })
            if (statusFilter) params.set("status", statusFilter)
            if (search) params.set("search", search)

            const res = await fetch(`${ADMIN_BASE_URL}/assessments?${params}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                setAssessments(data.data || [])
                const total = data.total || 0
                const perPage = data.limit || 20
                setTotalPages(Math.ceil(total / perPage) || 1)
            } else {
                toast.error("Failed to load assessments")
            }
        } catch {
            toast.error("Failed to load assessments")
        } finally {
            setLoading(false)
        }
    }, [token, page, statusFilter, search])

    useEffect(() => {
        fetchAssessments()
    }, [fetchAssessments])

    const handlePublish = async (id: string) => {
        if (!token) return
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${id}/publish`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Assessment published!")
                fetchAssessments()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to publish")
            }
        } catch {
            toast.error("Error publishing assessment")
        }
    }

    const handleArchive = async (id: string) => {
        if (!token) return
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${id}/archive`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Assessment archived!")
                fetchAssessments()
            } else {
                toast.error("Failed to archive")
            }
        } catch {
            toast.error("Error archiving assessment")
        }
    }

    const handleDelete = async (id: string) => {
        if (!window.confirm("Are you sure you want to delete this draft assessment?")) return
        if (!token) return
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/assessments/${id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Assessment deleted!")
                fetchAssessments()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to delete")
            }
        } catch {
            toast.error("Error deleting assessment")
        }
    }

    const formatDate = (d?: string) => {
        if (!d) return "—"
        return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">Assessments</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">Create and manage assessments for your organization</p>
                </div>
                <Button onClick={() => router.push("/assessments/create")}>
                    <Plus className="w-4 h-4 mr-2" /> Create Assessment
                </Button>
            </div>

            {/* Filters */}
            <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
                    <TextInput
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                        placeholder="Search assessments..."
                        className="pl-9"
                    />
                </div>
                <SelectInput
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
                    options={STATUS_OPTIONS}
                    className="w-44"
                />
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Title</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Start Date</TableHead>
                            <TableHead>End Date</TableHead>
                            <TableHead>Duration</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-12 text-[var(--color-text-secondary)]">
                                    <div className="flex items-center justify-center gap-2">
                                        <div className="w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
                                        Loading assessments...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : assessments.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-12 text-[var(--color-text-secondary)]">
                                    No assessments found. Create your first assessment to get started.
                                </TableCell>
                            </TableRow>
                        ) : (
                            assessments.map((a) => (
                                <TableRow key={a.id}>
                                    <TableCell className="font-medium text-[var(--color-heading)] max-w-[250px] truncate">
                                        <button
                                            onClick={() => router.push(`/assessments/create?edit=${a.id}`)}
                                            className="text-left hover:text-[var(--color-primary)] hover:underline transition-colors cursor-pointer"
                                        >
                                            {a.title}
                                        </button>
                                    </TableCell>
                                    <TableCell>
                                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[a.status as AssessmentStatus] || ""}`}>
                                            {a.status}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
                                            <Calendar className="w-3.5 h-3.5" />
                                            {formatDate(a.start_time)}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
                                            <Calendar className="w-3.5 h-3.5" />
                                            {formatDate(a.end_time)}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
                                            <Clock className="w-3.5 h-3.5" />
                                            {a.duration_minutes ? `${a.duration_minutes} min` : "—"}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button size="sm" variant="neutral" onClick={() => router.push(`/assessments/create?edit=${a.id}`)} className="h-8 text-xs">
                                                <Edit3 className="w-3.5 h-3.5 mr-1" /> Edit
                                            </Button>
                                            {a.status === "draft" && (
                                                <>
                                                    <Button size="sm" onClick={() => handlePublish(a.id!)} className="h-8 text-xs">
                                                        Publish
                                                    </Button>
                                                    <Button size="sm" variant="danger" onClick={() => handleDelete(a.id!)} className="h-8 text-xs">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                </>
                                            )}
                                            {(a.status === "active" || a.status === "closed") && (
                                                <Button size="sm" variant="danger" onClick={() => handleArchive(a.id!)} className="h-8 text-xs">
                                                    Archive
                                                </Button>
                                            )}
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
        </div>
    )
}
