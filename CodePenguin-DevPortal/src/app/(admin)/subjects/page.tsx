"use client"
import { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { FormField, TextInput, TextArea } from "@/components/ui/FormField"
import { ADMIN_BASE_URL } from "@/lib/config"
import { Plus, Search, Pencil, Trash2, RotateCcw, BookMarked } from "lucide-react"
import { getToken } from "@/lib/auth"
import type { Subject } from "@/lib/types"

export default function SubjectsPage() {
    const [subjects, setSubjects] = useState<Subject[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState("")

    // Form state
    const [showForm, setShowForm] = useState(false)
    const [editing, setEditing] = useState<Subject | null>(null)
    const [formName, setFormName] = useState("")
    const [formDisplayName, setFormDisplayName] = useState("")
    const [formDescription, setFormDescription] = useState("")
    const [submitting, setSubmitting] = useState(false)

    // Delete confirmation
    const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null)
    const [deleting, setDeleting] = useState(false)

    const token = getToken()

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mapSubject = (s: any): Subject => ({
        id: s.id,
        name: s.name,
        displayName: s.displayName || s.display_name || s.name,
        description: s.description,
        is_active: s.is_active,
    })

    const fetchSubjects = useCallback(async () => {
        if (!token) return
        setLoading(true)
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/subjects`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                const data = await res.json()
                const raw = data.subjects || data.data || (Array.isArray(data) ? data : [])
                setSubjects(raw.map(mapSubject))
            } else {
                toast.error("Failed to load subjects")
            }
        } catch {
            toast.error("Failed to load subjects")
        } finally {
            setLoading(false)
        }
    }, [token])

    useEffect(() => {
        fetchSubjects()
    }, [fetchSubjects])

    // Filtered subjects
    const filtered = subjects.filter(
        (s) =>
            s.displayName.toLowerCase().includes(search.toLowerCase()) ||
            s.name.toLowerCase().includes(search.toLowerCase()) ||
            (s.description || "").toLowerCase().includes(search.toLowerCase())
    )

    // Open create form
    const openCreate = () => {
        setEditing(null)
        setFormName("")
        setFormDisplayName("")
        setFormDescription("")
        setShowForm(true)
    }

    // Open edit form
    const openEdit = (s: Subject) => {
        setEditing(s)
        setFormName(s.name)
        setFormDisplayName(s.displayName)
        setFormDescription(s.description || "")
        setShowForm(true)
    }

    // Auto-generate name from displayName
    const handleDisplayNameChange = (value: string) => {
        setFormDisplayName(value)
        if (!editing) {
            setFormName(
                value
                    .toLowerCase()
                    .replace(/[^a-z0-9\s]/g, "")
                    .replace(/\s+/g, "_")
                    .replace(/_+/g, "_")
                    .replace(/^_|_$/g, "")
            )
        }
    }

    // Submit create / update
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!token) return

        if (!formDisplayName.trim()) return toast.error("Display name is required")
        if (!formName.trim()) return toast.error("Internal name is required")

        setSubmitting(true)

        const payload = {
            name: formName,
            displayName: formDisplayName,
            description: formDescription || undefined,
        }

        try {
            const isEditing = !!editing?.id
            const url = isEditing
                ? `${ADMIN_BASE_URL}/subjects/${editing.id}`
                : `${ADMIN_BASE_URL}/subjects`

            const res = await fetch(url, {
                method: isEditing ? "PUT" : "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            })

            if (res.ok) {
                toast.success(isEditing ? "Subject updated!" : "Subject created!")
                setShowForm(false)
                fetchSubjects()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to save subject")
            }
        } catch {
            toast.error("Error saving subject")
        } finally {
            setSubmitting(false)
        }
    }

    // Delete subject
    const handleDelete = async () => {
        if (!token || !deleteTarget?.id) return
        setDeleting(true)
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/subjects/${deleteTarget.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            })
            if (res.ok) {
                toast.success("Subject deleted!")
                setDeleteTarget(null)
                fetchSubjects()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to delete subject")
            }
        } catch {
            toast.error("Error deleting subject")
        } finally {
            setDeleting(false)
        }
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">Subjects</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                        Manage subjects used for categorizing questions and assessments
                    </p>
                </div>
                <Button onClick={openCreate}>
                    <Plus className="w-4 h-4 mr-2" /> New Subject
                </Button>
            </div>

            {/* Search */}
            <div className="relative max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
                <TextInput
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search subjects..."
                    className="pl-9"
                />
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Display Name</TableHead>
                            <TableHead>Internal Key</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center py-12 text-[var(--color-text-secondary)]">
                                    <div className="flex items-center justify-center gap-2">
                                        <div className="w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
                                        Loading subjects...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : filtered.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center py-12 text-[var(--color-text-secondary)]">
                                    <div className="flex flex-col items-center gap-2">
                                        <BookMarked className="w-8 h-8 text-[var(--color-text-secondary)]/40" />
                                        <p>{search ? "No subjects match your search." : "No subjects yet. Create your first subject to get started."}</p>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            filtered.map((s) => (
                                <TableRow key={s.id}>
                                    <TableCell className="font-medium text-[var(--color-heading)]">
                                        {s.displayName}
                                    </TableCell>
                                    <TableCell>
                                        <code className="px-2 py-0.5 rounded-md bg-[var(--color-neutral)] text-xs text-[var(--color-text-secondary)] font-mono">
                                            {s.name}
                                        </code>
                                    </TableCell>
                                    <TableCell className="text-[var(--color-text-secondary)] max-w-[300px] truncate">
                                        {s.description || "—"}
                                    </TableCell>
                                    <TableCell>
                                        <span
                                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${s.is_active === false
                                                ? "bg-red-500/10 text-red-400"
                                                : "bg-green-500/10 text-green-400"
                                                }`}
                                        >
                                            {s.is_active === false ? "Inactive" : "Active"}
                                        </span>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button size="sm" variant="neutral" onClick={() => openEdit(s)} className="h-8 text-xs">
                                                <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                                            </Button>
                                            <Button size="sm" variant="danger" onClick={() => setDeleteTarget(s)} className="h-8 text-xs">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Create/Edit Modal */}
            <Modal
                isOpen={showForm}
                onClose={() => setShowForm(false)}
                title={editing ? "Edit Subject" : "Create Subject"}
                className="max-w-md"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <FormField label="Display Name" required description="Shown in the UI">
                        <TextInput
                            value={formDisplayName}
                            onChange={(e) => handleDisplayNameChange(e.target.value)}
                            placeholder="e.g. Computer Science"
                            autoFocus
                        />
                    </FormField>

                    <FormField label="Internal Key" required description="Used in CSV matching, no spaces">
                        <TextInput
                            value={formName}
                            onChange={(e) => setFormName(e.target.value)}
                            placeholder="e.g. computer_science"
                            className="font-mono text-sm"
                        />
                    </FormField>

                    <FormField label="Description">
                        <TextArea
                            value={formDescription}
                            onChange={(e) => setFormDescription(e.target.value)}
                            placeholder="Optional description of this subject"
                            rows={3}
                        />
                    </FormField>

                    <div className="flex justify-end gap-3 pt-3 border-t border-[var(--color-glass-border)]">
                        <Button type="button" variant="neutral" onClick={() => setShowForm(false)}>Cancel</Button>
                        <Button type="submit" disabled={submitting}>
                            {submitting ? "Saving..." : editing ? "Update Subject" : "Create Subject"}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                title="Delete Subject"
                className="max-w-sm"
            >
                <div className="space-y-4">
                    <p className="text-sm text-[var(--color-body)]">
                        Are you sure you want to delete{" "}
                        <span className="font-semibold text-[var(--color-heading)]">{deleteTarget?.displayName}</span>?
                        This action cannot be undone.
                    </p>
                    <div className="flex justify-end gap-3">
                        <Button variant="neutral" onClick={() => setDeleteTarget(null)}>Cancel</Button>
                        <Button variant="danger" onClick={handleDelete} disabled={deleting}>
                            {deleting ? "Deleting..." : "Delete"}
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    )
}
