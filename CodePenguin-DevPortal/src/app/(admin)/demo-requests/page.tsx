"use client"
import { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"

interface DemoRequest {
    id: string
    email: string
    first_name: string
    last_name: string
    company_name: string
    job_title: string
    company_size: string
    country: string
    solution_interest: string
    status: "new" | "contacted" | "scheduled" | "completed" | "rejected"
    notes?: string
    created_at: string
}

type StatusFilter = "new" | "contacted" | "scheduled" | "completed" | "rejected" | ""

export default function DemoRequestsPage() {
    const [requests, setRequests] = useState<DemoRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("")
    const [selectedRequest, setSelectedRequest] = useState<DemoRequest | null>(null)
    const [updatingStatus, setUpdatingStatus] = useState(false)

    const fetchRequests = useCallback(async () => {
        setLoading(true)
        const token = getToken()
        if (!token) return

        try {
            const url = statusFilter
                ? `${ADMIN_BASE_URL}/demo-requests?status=${statusFilter}`
                : `${ADMIN_BASE_URL}/demo-requests`
            const res = await fetch(url, {
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                const data = await res.json()
                setRequests(data.demoRequests || [])
            } else {
                toast.error("Failed to load demo requests")
            }
        } catch (error) {
            console.error("Failed to fetch demo requests", error)
            toast.error("Failed to load demo requests")
        } finally {
            setLoading(false)
        }
    }, [statusFilter])

    useEffect(() => {
        fetchRequests()
    }, [fetchRequests])

    const handleUpdateStatus = async (id: string, newStatus: string) => {
        const token = getToken()
        if (!token) return
        setUpdatingStatus(true)

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/demo-requests/${id}/status`, {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ status: newStatus })
            })
            if (res.ok) {
                toast.success(`Status updated to "${newStatus}"`)
                setSelectedRequest(null)
                fetchRequests()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to update status")
            }
        } catch (error) {
            toast.error("Error updating status")
        } finally {
            setUpdatingStatus(false)
        }
    }

    const statusColor = (s: string) => {
        switch (s) {
            case "new": return "bg-blue-500/10 text-blue-400"
            case "contacted": return "bg-yellow-500/10 text-yellow-400"
            case "scheduled": return "bg-purple-500/10 text-purple-400"
            case "completed": return "bg-green-500/10 text-green-400"
            case "rejected": return "bg-red-500/10 text-red-400"
            default: return "bg-gray-500/10 text-gray-400"
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-[var(--color-heading)]">Demo Requests</h1>
                <div className="flex items-center space-x-2">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                        className="bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-md px-3 py-1.5 text-sm text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none"
                    >
                        <option value="">All</option>
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="rejected">Rejected</option>
                    </select>
                    <Button variant="neutral" onClick={fetchRequests}>Refresh</Button>
                </div>
            </div>

            <div className="glass-card overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Company</TableHead>
                            <TableHead>Job Title</TableHead>
                            <TableHead>Interest</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={7} className="text-center py-8 text-[var(--color-text-secondary)]">Loading demo requests...</TableCell>
                            </TableRow>
                        ) : requests.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} className="text-center py-8 text-[var(--color-text-secondary)]">No demo requests found.</TableCell>
                            </TableRow>
                        ) : (
                            requests.map((req) => (
                                <TableRow key={req.id}>
                                    <TableCell className="font-medium text-[var(--color-heading)]">{req.first_name} {req.last_name}</TableCell>
                                    <TableCell>{req.email}</TableCell>
                                    <TableCell>{req.company_name}</TableCell>
                                    <TableCell>{req.job_title}</TableCell>
                                    <TableCell>{req.solution_interest}</TableCell>
                                    <TableCell>
                                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${statusColor(req.status)}`}>
                                            {req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                                        </span>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button size="sm" variant="neutral" onClick={() => setSelectedRequest(req)} className="h-8 text-xs">View</Button>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            {selectedRequest && (
                <Modal isOpen={!!selectedRequest} onClose={() => setSelectedRequest(null)} title="Demo Request Details" className="max-w-2xl">
                    <div className="space-y-5">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Name</span>
                                <span className="text-[var(--color-body)] font-medium">{selectedRequest.first_name} {selectedRequest.last_name}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Email</span>
                                <span className="text-[var(--color-body)]">{selectedRequest.email}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Company</span>
                                <span className="text-[var(--color-body)]">{selectedRequest.company_name}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Job Title</span>
                                <span className="text-[var(--color-body)]">{selectedRequest.job_title}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Company Size</span>
                                <span className="text-[var(--color-body)]">{selectedRequest.company_size}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Country</span>
                                <span className="text-[var(--color-body)]">{selectedRequest.country}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Solution Interest</span>
                                <span className="text-[var(--color-body)]">{selectedRequest.solution_interest}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Submitted</span>
                                <span className="text-[var(--color-body)]">{new Date(selectedRequest.created_at).toLocaleDateString()}</span>
                            </div>
                        </div>

                        <div className="border-t border-[var(--color-glass-border)] pt-4">
                            <span className="block text-sm text-[var(--color-text-secondary)] mb-2">Current Status</span>
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${statusColor(selectedRequest.status)}`}>
                                {selectedRequest.status.charAt(0).toUpperCase() + selectedRequest.status.slice(1)}
                            </span>
                        </div>

                        <div className="border-t border-[var(--color-glass-border)] pt-4">
                            <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Update Status</span>
                            <div className="flex flex-wrap gap-2">
                                {["new", "contacted", "scheduled", "completed", "rejected"]
                                    .filter(s => s !== selectedRequest.status)
                                    .map(s => (
                                        <Button
                                            key={s}
                                            size="sm"
                                            variant={s === "rejected" ? "danger" : s === "completed" ? "primary" : "neutral"}
                                            onClick={() => handleUpdateStatus(selectedRequest.id, s)}
                                            disabled={updatingStatus}
                                            className="h-8 text-xs capitalize"
                                        >
                                            {s}
                                        </Button>
                                    ))
                                }
                            </div>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    )
}
