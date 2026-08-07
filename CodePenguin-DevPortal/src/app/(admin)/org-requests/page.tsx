"use client"
import { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"

interface Organization {
    id: string
    name: string
    slug: string
    orgType: string
    contactEmail: string
    website?: string
    message?: string
    isActive: boolean
    isApproved: boolean
    inviteSentAt: string | null
    inviteStatus: "not_sent" | "pending" | "used" | "expired"
    superAdminCreated: boolean
    created_at?: string
    requested_by_email?: string
    requested_by_name?: string
}

// Also keep legacy request shape for pending/rejected that come from /requests endpoint
interface OrgRequest {
    id: string
    org_name: string
    org_type: string
    contact_email: string
    website: string
    message: string
    status: "pending" | "approved" | "rejected"
    created_at: string
    requested_by_email?: string
    requested_by_name?: string
}

// Unified display item
interface DisplayOrg {
    id: string
    name: string
    slug?: string
    orgType: string
    contactEmail: string
    website?: string
    message?: string
    status: "pending" | "approved" | "rejected"
    isActive?: boolean
    inviteSentAt?: string | null
    inviteStatus?: "not_sent" | "pending" | "used" | "expired"
    superAdminCreated?: boolean
    createdAt: string
    requestedByEmail?: string
    requestedByName?: string
}

export default function OrgRequestsPage() {
    const [orgs, setOrgs] = useState<DisplayOrg[]>([])
    const [loading, setLoading] = useState(true)
    const [selectedOrg, setSelectedOrg] = useState<DisplayOrg | null>(null)
    const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all")
    const [approveSlug, setApproveSlug] = useState("")
    const [rejectReason, setRejectReason] = useState("")
    const [actionMode, setActionMode] = useState<"view" | "approve" | "reject">("view")
    const [processing, setProcessing] = useState(false)
    const [sendingInvite, setSendingInvite] = useState(false)
    const [showInviteConfirm, setShowInviteConfirm] = useState(false)
    const [lastInviteLink, setLastInviteLink] = useState<string | null>(null)

    const fetchData = useCallback(async () => {
        setLoading(true)
        const token = getToken()
        if (!token) return

        try {
            if (statusFilter === "approved") {
                // Use enriched orgs endpoint for approved orgs
                const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/orgs`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                if (res.ok) {
                    const data = await res.json()
                    const mapped: DisplayOrg[] = (data.organizations || []).map((o: Organization) => ({
                        id: o.id,
                        name: o.name,
                        slug: o.slug,
                        orgType: o.orgType,
                        contactEmail: o.contactEmail,
                        website: o.website,
                        message: o.message,
                        status: "approved" as const,
                        isActive: o.isActive,
                        inviteSentAt: o.inviteSentAt,
                        inviteStatus: o.inviteStatus,
                        superAdminCreated: o.superAdminCreated,
                        createdAt: o.created_at || "",
                        requestedByEmail: o.requested_by_email,
                        requestedByName: o.requested_by_name,
                    }))
                    setOrgs(mapped)
                } else {
                    toast.error("Failed to load organizations")
                }
            } else if (statusFilter === "all") {
                // Fetch both enriched orgs + pending/rejected requests in parallel
                const [orgsRes, pendingRes, rejectedRes] = await Promise.all([
                    fetch(`${ADMIN_BASE_URL}/platform-admin/orgs`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }),
                    fetch(`${ADMIN_BASE_URL}/platform-admin/requests?status=pending`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }).then(r => r.ok ? r.json() : { requests: [] }),
                    fetch(`${ADMIN_BASE_URL}/platform-admin/requests?status=rejected`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }).then(r => r.ok ? r.json() : { requests: [] }),
                ])

                const approvedOrgs: DisplayOrg[] = orgsRes.ok
                    ? ((await orgsRes.json()).organizations || []).map((o: Organization) => ({
                        id: o.id,
                        name: o.name,
                        slug: o.slug,
                        orgType: o.orgType,
                        contactEmail: o.contactEmail,
                        website: o.website,
                        message: o.message,
                        status: "approved" as const,
                        isActive: o.isActive,
                        inviteSentAt: o.inviteSentAt,
                        inviteStatus: o.inviteStatus,
                        superAdminCreated: o.superAdminCreated,
                        createdAt: o.created_at || "",
                        requestedByEmail: o.requested_by_email,
                        requestedByName: o.requested_by_name,
                    }))
                    : []

                const mapRequest = (r: OrgRequest): DisplayOrg => ({
                    id: r.id,
                    name: r.org_name,
                    orgType: r.org_type,
                    contactEmail: r.contact_email,
                    website: r.website,
                    message: r.message,
                    status: r.status,
                    createdAt: r.created_at,
                    requestedByEmail: r.requested_by_email,
                    requestedByName: r.requested_by_name,
                })

                const pending = (pendingRes.requests || []).map(mapRequest)
                const rejected = (rejectedRes.requests || []).map(mapRequest)

                const all = [...approvedOrgs, ...pending, ...rejected]
                all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                setOrgs(all)
            } else {
                // pending or rejected — use requests endpoint
                const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/requests?status=${statusFilter}`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                if (res.ok) {
                    const data = await res.json()
                    const mapped: DisplayOrg[] = (data.requests || []).map((r: OrgRequest) => ({
                        id: r.id,
                        name: r.org_name,
                        orgType: r.org_type,
                        contactEmail: r.contact_email,
                        website: r.website,
                        message: r.message,
                        status: r.status,
                        createdAt: r.created_at,
                        requestedByEmail: r.requested_by_email,
                        requestedByName: r.requested_by_name,
                    }))
                    setOrgs(mapped)
                } else {
                    toast.error("Failed to load org requests")
                }
            }
        } catch (error) {
            console.error("Failed to fetch org data", error)
            toast.error("Failed to load org data")
        } finally {
            setLoading(false)
        }
    }, [statusFilter])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    const handleApprove = async () => {
        if (!selectedOrg || !approveSlug.trim()) {
            toast.error("Slug is required for approval")
            return
        }
        const token = getToken()
        if (!token) return
        setProcessing(true)

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/requests/${selectedOrg.id}/approve`, {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ slug: approveSlug.trim().toLowerCase() })
            })
            if (res.ok) {
                const data = await res.json()
                toast.success("Organization approved and provisioned!")
                if (data.inviteLink) {
                    setLastInviteLink(data.inviteLink)
                    toast.success("Invite link generated — invite was auto-sent to contact email")
                }
                closeModal()
                fetchData()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to approve")
            }
        } catch (error) {
            toast.error("Error approving organization")
        } finally {
            setProcessing(false)
        }
    }

    const handleReject = async () => {
        if (!selectedOrg) return
        const token = getToken()
        if (!token) return
        setProcessing(true)

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/requests/${selectedOrg.id}/reject`, {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ reason: rejectReason || undefined })
            })
            if (res.ok) {
                toast.success("Organization request rejected")
                closeModal()
                fetchData()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to reject")
            }
        } catch (error) {
            toast.error("Error rejecting organization")
        } finally {
            setProcessing(false)
        }
    }

    const closeModal = () => {
        setSelectedOrg(null)
        setActionMode("view")
        setApproveSlug("")
        setRejectReason("")
        setShowInviteConfirm(false)
        setLastInviteLink(null)
    }

    const openDetails = (org: DisplayOrg) => {
        setSelectedOrg(org)
        setActionMode("view")
        setShowInviteConfirm(false)
        setLastInviteLink(null)
        setApproveSlug(org.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""))
    }

    const handleSendInvite = async () => {
        if (!selectedOrg) return
        const token = getToken()
        if (!token) return
        setSendingInvite(true)

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/orgs/${selectedOrg.id}/send-invite`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            })
            if (res.ok) {
                const data = await res.json()
                toast.success(data.message || "Invite email sent successfully")
                if (data.inviteLink) {
                    setLastInviteLink(data.inviteLink)
                }
                setShowInviteConfirm(false)
                fetchData()
            } else {
                const err = await res.json()
                toast.error(err.message || "Failed to send invite. Please try again.")
            }
        } catch (error) {
            toast.error("Failed to send invite. Please try again.")
        } finally {
            setSendingInvite(false)
        }
    }

    const inviteStatusLabel = (status?: string) => {
        switch (status) {
            case "pending": return { text: "Pending", color: "bg-yellow-500/10 text-yellow-400" }
            case "used": return { text: "Used", color: "bg-green-500/10 text-green-400" }
            case "expired": return { text: "Expired", color: "bg-red-500/10 text-red-400" }
            default: return { text: "Not Sent", color: "bg-gray-500/10 text-gray-400" }
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-[var(--color-heading)]">Organization Access Requests</h1>
                <div className="flex items-center space-x-2">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as "all" | "pending" | "approved" | "rejected")}
                        className="bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-md px-3 py-1.5 text-sm text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none"
                    >
                        <option value="all">All</option>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                    </select>
                    <Button variant="neutral" onClick={fetchData}>Refresh</Button>
                </div>
            </div>

            <div className="glass-card overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Organization</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Contact Email</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Invite</TableHead>
                            <TableHead>Super Admin</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={7} className="text-center py-8 text-[var(--color-text-secondary)]">Loading...</TableCell>
                            </TableRow>
                        ) : orgs.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} className="text-center py-8 text-[var(--color-text-secondary)]">No organization requests found.</TableCell>
                            </TableRow>
                        ) : (
                            orgs.map((org) => {
                                const invite = inviteStatusLabel(org.inviteStatus)
                                return (
                                    <TableRow key={org.id}>
                                        <TableCell className="font-medium text-[var(--color-heading)]">
                                            {org.name}
                                            {org.slug && <span className="block text-xs text-[var(--color-text-secondary)] font-mono">{org.slug}</span>}
                                        </TableCell>
                                        <TableCell className="capitalize">{org.orgType}</TableCell>
                                        <TableCell>{org.contactEmail}</TableCell>
                                        <TableCell>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${org.status === 'approved' ? 'bg-green-500/10 text-green-400' :
                                                org.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                                                    'bg-purple-500/10 text-purple-400'
                                                }`}>
                                                {org.status.charAt(0).toUpperCase() + org.status.slice(1)}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            {org.status === 'approved' ? (
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${invite.color}`}>
                                                    {invite.text}
                                                </span>
                                            ) : (
                                                <span className="text-[var(--color-text-secondary)] text-xs">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            {org.status === 'approved' ? (
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${org.superAdminCreated ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'
                                                    }`}>
                                                    {org.superAdminCreated ? "Created" : "Not Created"}
                                                </span>
                                            ) : (
                                                <span className="text-[var(--color-text-secondary)] text-xs">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" variant="neutral" onClick={() => openDetails(org)} className="h-8 text-xs">View</Button>
                                        </TableCell>
                                    </TableRow>
                                )
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Detail Modal */}
            {selectedOrg && (
                <Modal isOpen={!!selectedOrg} onClose={closeModal} title="Organization Details" className="max-w-2xl">
                    <div className="space-y-5">
                        {/* Basic Info */}
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Organization Name</span>
                                <span className="text-[var(--color-body)] font-medium">{selectedOrg.name}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Type</span>
                                <span className="text-[var(--color-body)] capitalize">{selectedOrg.orgType}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Contact Email</span>
                                <span className="text-[var(--color-body)]">{selectedOrg.contactEmail}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Website</span>
                                <span className="text-[var(--color-body)]">{selectedOrg.website || "—"}</span>
                            </div>
                            {selectedOrg.requestedByName || selectedOrg.requestedByEmail ? (
                                <div>
                                    <span className="block text-[var(--color-text-secondary)]">Requested By</span>
                                    <span className="text-[var(--color-body)]">{selectedOrg.requestedByName || selectedOrg.requestedByEmail}</span>
                                </div>
                            ) : null}
                            {selectedOrg.createdAt && (
                                <div>
                                    <span className="block text-[var(--color-text-secondary)]">Submitted</span>
                                    <span className="text-[var(--color-body)]">{new Date(selectedOrg.createdAt).toLocaleDateString()}</span>
                                </div>
                            )}
                        </div>

                        {selectedOrg.message && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <span className="block text-sm text-[var(--color-text-secondary)] mb-1">Message</span>
                                <p className="text-sm text-[var(--color-body)]">{selectedOrg.message}</p>
                            </div>
                        )}

                        {/* Status & Provisioning Info */}
                        <div className="border-t border-[var(--color-glass-border)] pt-4">
                            <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Status & Provisioning</span>
                            <div className="grid grid-cols-2 gap-3 text-sm">
                                <div className="flex items-center gap-2">
                                    <span className="text-[var(--color-text-secondary)]">Request Status:</span>
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${selectedOrg.status === 'approved' ? 'bg-green-500/10 text-green-400' :
                                        selectedOrg.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                                            'bg-purple-500/10 text-purple-400'
                                        }`}>
                                        {selectedOrg.status.charAt(0).toUpperCase() + selectedOrg.status.slice(1)}
                                    </span>
                                </div>

                                {selectedOrg.slug && (
                                    <div>
                                        <span className="text-[var(--color-text-secondary)]">Slug: </span>
                                        <span className="text-[var(--color-body)] font-mono text-xs bg-[var(--color-neutral)] px-1.5 py-0.5 rounded">{selectedOrg.slug}</span>
                                    </div>
                                )}

                                {selectedOrg.status === 'approved' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[var(--color-text-secondary)]">Active:</span>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${selectedOrg.isActive ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                                                {selectedOrg.isActive ? "Yes" : "No"}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <span className="text-[var(--color-text-secondary)]">Invite Status:</span>
                                            {(() => {
                                                const inv = inviteStatusLabel(selectedOrg.inviteStatus)
                                                return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${inv.color}`}>{inv.text}</span>
                                            })()}
                                        </div>

                                        {selectedOrg.inviteSentAt && (
                                            <div>
                                                <span className="text-[var(--color-text-secondary)]">Invite Sent: </span>
                                                <span className="text-[var(--color-body)] text-xs">{new Date(selectedOrg.inviteSentAt).toLocaleString()}</span>
                                            </div>
                                        )}

                                        <div className="flex items-center gap-2">
                                            <span className="text-[var(--color-text-secondary)]">Super Admin:</span>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${selectedOrg.superAdminCreated ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
                                                {selectedOrg.superAdminCreated ? "Created" : "Not Created"}
                                            </span>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Invite Link display (after sending) */}
                        {lastInviteLink && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <span className="block text-sm text-[var(--color-text-secondary)] mb-1">Invite Link</span>
                                <div className="flex items-center gap-2">
                                    <code className="flex-1 text-xs bg-[var(--color-neutral)] text-[var(--color-body)] px-3 py-2 rounded-md break-all">{lastInviteLink}</code>
                                    <Button size="sm" variant="neutral" onClick={() => { navigator.clipboard.writeText(lastInviteLink); toast.success("Copied to clipboard") }} className="h-8 text-xs shrink-0">
                                        Copy
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Send Invite — only for approved orgs without a super admin */}
                        {selectedOrg.status === 'approved' && !selectedOrg.superAdminCreated && actionMode === 'view' && !showInviteConfirm && (
                            <div className="flex justify-end pt-4 border-t border-[var(--color-glass-border)]">
                                <Button
                                    variant="primary"
                                    onClick={() => setShowInviteConfirm(true)}
                                >
                                    {selectedOrg.inviteStatus === 'not_sent' ? 'Send Super Admin Invite' : 'Resend Invite'}
                                </Button>
                            </div>
                        )}

                        {/* Invite Confirmation */}
                        {showInviteConfirm && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4 space-y-3">
                                <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-lg p-4">
                                    <p className="text-sm text-[var(--color-body)]">
                                        Are you sure you want to send a Super Admin invite to{" "}
                                        <strong className="text-[var(--color-heading)]">{selectedOrg.contactEmail}</strong>?
                                    </p>
                                    <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                                        An email will be sent with a link to set up the super admin account for <strong>{selectedOrg.name}</strong>.
                                    </p>
                                </div>
                                <div className="flex justify-end space-x-2">
                                    <Button variant="neutral" onClick={() => setShowInviteConfirm(false)} disabled={sendingInvite}>
                                        Cancel
                                    </Button>
                                    <Button variant="primary" onClick={handleSendInvite} disabled={sendingInvite}>
                                        {sendingInvite ? (
                                            <span className="flex items-center gap-2">
                                                <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                                </svg>
                                                Sending...
                                            </span>
                                        ) : "Send Invite"}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Pending actions */}
                        {selectedOrg.status === 'pending' && actionMode === 'view' && (
                            <div className="flex justify-end space-x-3 pt-4 border-t border-[var(--color-glass-border)]">
                                <Button variant="danger" onClick={() => setActionMode("reject")}>Reject</Button>
                                <Button variant="primary" onClick={() => setActionMode("approve")}>Approve</Button>
                            </div>
                        )}

                        {actionMode === 'approve' && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4 space-y-3">
                                <h3 className="text-sm font-medium text-[var(--color-heading)]">Approve Organization</h3>
                                <div>
                                    <label className="block text-sm text-[var(--color-text-secondary)] mb-1">
                                        Subdomain Slug <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={approveSlug}
                                        onChange={(e) => setApproveSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-md px-3 py-2 text-sm text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none"
                                        placeholder="e.g. acme-corp"
                                    />
                                    <p className="text-xs text-[var(--color-text-secondary)] mt-1">This will be used as: <code>{approveSlug || "slug"}.code-penguin.com</code></p>
                                </div>
                                <div className="flex justify-end space-x-2">
                                    <Button variant="neutral" onClick={() => setActionMode("view")}>Back</Button>
                                    <Button variant="primary" onClick={handleApprove} disabled={processing || !approveSlug.trim()}>
                                        {processing ? "Provisioning..." : "Approve & Provision"}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {actionMode === 'reject' && (
                            <div className="border-t border-[var(--color-glass-border)] pt-4 space-y-3">
                                <h3 className="text-sm font-medium text-[var(--color-heading)]">Reject Organization</h3>
                                <textarea
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    className="w-full h-24 bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-md p-3 text-sm text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none"
                                    placeholder="Reason for rejection (optional)..."
                                />
                                <div className="flex justify-end space-x-2">
                                    <Button variant="neutral" onClick={() => setActionMode("view")}>Back</Button>
                                    <Button variant="danger" onClick={handleReject} disabled={processing}>
                                        {processing ? "Rejecting..." : "Confirm Reject"}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    )
}
