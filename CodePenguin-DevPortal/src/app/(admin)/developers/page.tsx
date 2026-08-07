"use client"
import { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { Plus, Mail, Trash2, Settings, CheckCircle2, Clock, XCircle, Power, RotateCcw, ChevronDown, ChevronUp } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"

interface DeveloperPermission {
    feature_id: string
    feature_name: string
    feature_label: string
    granted: boolean
}

interface JuniorDeveloper {
    id: string
    email: string
    role: string
    status: "pending_invite" | "active" | "inactive"
    invite_sent_at: string
    invite_expires_at: string
    invite_accepted_at?: string
    created_at: string
    user_id?: string
    name?: string
    avatar_url?: string
    permissions: DeveloperPermission[]
}

interface DevFeature {
    id: string
    name: string
    label: string
    description: string
    icon: string
    route: string
    category: string
}

export default function DevelopersPage() {
    const [developers, setDevelopers] = useState<JuniorDeveloper[]>([])
    const [features, setFeatures] = useState<DevFeature[]>([])
    const [loading, setLoading] = useState(true)
    const [showInviteModal, setShowInviteModal] = useState(false)
    const [showPermissionsModal, setShowPermissionsModal] = useState(false)
    const [selectedDeveloper, setSelectedDeveloper] = useState<JuniorDeveloper | null>(null)

    // Invite form state
    const [inviteEmail, setInviteEmail] = useState("")
    const [selectedFeatures, setSelectedFeatures] = useState<string[]>([])
    const [inviting, setInviting] = useState(false)

    // Permissions edit state
    const [editingPermissions, setEditingPermissions] = useState<Record<string, boolean>>({})
    const [savingPermissions, setSavingPermissions] = useState(false)

    // Status update state
    const [togglingStatus, setTogglingStatus] = useState<string | null>(null)
    const [resending, setResending] = useState<string | null>(null)

    // Category collapse state for permissions modal
    const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set())

    const token = getToken()

    // Fetch developers and features
    const fetchData = useCallback(async () => {
        if (!token) return
        setLoading(true)

        try {
            const [devsRes, featuresRes] = await Promise.all([
                fetch(`${ADMIN_BASE_URL}/platform-admin/junior-developers`, {
                    headers: { Authorization: `Bearer ${token}` },
                }),
                fetch(`${ADMIN_BASE_URL}/platform-admin/dev-features`, {
                    headers: { Authorization: `Bearer ${token}` },
                }),
            ])

            if (devsRes.ok) {
                const devsData = await devsRes.json()
                setDevelopers(devsData.developers || [])
            }

            if (featuresRes.ok) {
                const featuresData = await featuresRes.json()
                setFeatures(featuresData.features || [])
            }
        } catch (error) {
            console.error("Failed to fetch data:", error)
            toast.error("Failed to load developers")
        } finally {
            setLoading(false)
        }
    }, [token])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // Handle invite submission
    const handleSendInvite = async () => {
        if (!inviteEmail.trim() || selectedFeatures.length === 0) {
            toast.error("Email and at least one feature are required")
            return
        }

        setInviting(true)
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/junior-developers`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    email: inviteEmail,
                    selectedFeatures: selectedFeatures,
                }),
            })

            const data = await res.json()

            if (res.ok) {
                toast.success(`Invite sent to ${inviteEmail}`)
                setInviteEmail("")
                setSelectedFeatures([])
                setShowInviteModal(false)
                fetchData()
            } else {
                toast.error(data.error || "Failed to send invite")
            }
        } catch (error) {
            console.error("Error sending invite:", error)
            toast.error("Failed to send invite")
        } finally {
            setInviting(false)
        }
    }

    // Handle permission update
    const handleSavePermissions = async () => {
        if (!selectedDeveloper) return

        setSavingPermissions(true)
        try {
            const res = await fetch(
                `${ADMIN_BASE_URL}/platform-admin/junior-developers/${selectedDeveloper.id}/permissions`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ featureUpdates: editingPermissions }),
                }
            )

            if (res.ok) {
                toast.success("Permissions updated successfully")
                setShowPermissionsModal(false)
                fetchData()
            } else {
                toast.error("Failed to update permissions")
            }
        } catch (error) {
            console.error("Error updating permissions:", error)
            toast.error("Failed to update permissions")
        } finally {
            setSavingPermissions(false)
        }
    }

    // Handle status toggle (activate/deactivate)
    const handleToggleStatus = async (dev: JuniorDeveloper) => {
        const newStatus = dev.status === "active" ? "inactive" : "active"
        const action = newStatus === "active" ? "activate" : "deactivate"
        
        if (!window.confirm(`Are you sure you want to ${action} ${dev.email}?`)) return

        setTogglingStatus(dev.id)
        try {
            const res = await fetch(
                `${ADMIN_BASE_URL}/platform-admin/junior-developers/${dev.id}/status`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ status: newStatus }),
                }
            )

            if (res.ok) {
                toast.success(`Developer ${action}d successfully`)
                fetchData()
            } else {
                toast.error(`Failed to ${action} developer`)
            }
        } catch (error) {
            console.error(`Error ${action} developer:`, error)
            toast.error(`Failed to ${action} developer`)
        } finally {
            setTogglingStatus(null)
        }
    }

    // Handle resend invite (delete + recreate)
    const handleResendInvite = async (dev: JuniorDeveloper) => {
        if (!window.confirm(`Resend invite to ${dev.email}? This will generate a new invite link.`)) return

        setResending(dev.id)
        try {
            // Get the developer's current granted features
            const grantedFeatures = dev.permissions
                .filter(p => p.granted)
                .map(p => p.feature_name)

            if (grantedFeatures.length === 0) {
                toast.error("Developer has no features granted. Edit permissions first.")
                setResending(null)
                return
            }

            // Delete the old record
            await fetch(`${ADMIN_BASE_URL}/platform-admin/junior-developers/${dev.id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            })

            // Create a new invite with the same features
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/junior-developers`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    email: dev.email,
                    selectedFeatures: grantedFeatures,
                }),
            })

            if (res.ok) {
                toast.success(`New invite sent to ${dev.email}`)
                fetchData()
            } else {
                const data = await res.json()
                toast.error(data.error || "Failed to resend invite")
            }
        } catch (error) {
            console.error("Error resending invite:", error)
            toast.error("Failed to resend invite")
        } finally {
            setResending(null)
        }
    }

    // Handle delete developer
    const handleDeleteDeveloper = async (developerId: string) => {
        if (!window.confirm("Are you sure you want to remove this developer? This action cannot be undone.")) return

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/junior-developers/${developerId}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            })

            if (res.ok) {
                toast.success("Developer removed")
                fetchData()
            } else {
                toast.error("Failed to remove developer")
            }
        } catch (error) {
            console.error("Error deleting developer:", error)
            toast.error("Failed to remove developer")
        }
    }

    // Open permissions modal
    const openPermissionsModal = (dev: JuniorDeveloper) => {
        setSelectedDeveloper(dev)
        const perms: Record<string, boolean> = {}
        // Initialize with all features (default to false if not in dev's permissions)
        features.forEach((f) => {
            const devPerm = dev.permissions.find(p => p.feature_name === f.name)
            perms[f.name] = devPerm?.granted ?? false
        })
        setEditingPermissions(perms)
        setCollapsedCategories(new Set())
        setShowPermissionsModal(true)
    }

    // Group features by category
    const getFeaturesByCategory = () => {
        const grouped: Record<string, DevFeature[]> = {}
        features.forEach((f) => {
            const cat = f.category || "Other"
            if (!grouped[cat]) grouped[cat] = []
            grouped[cat].push(f)
        })
        return grouped
    }

    // Toggle category collapse
    const toggleCategory = (category: string) => {
        setCollapsedCategories((prev) => {
            const next = new Set(prev)
            if (next.has(category)) {
                next.delete(category)
            } else {
                next.add(category)
            }
            return next
        })
    }

    // Select/deselect all features
    const handleSelectAll = (select: boolean) => {
        const newPerms: Record<string, boolean> = {}
        features.forEach((f) => {
            newPerms[f.name] = select
        })
        setEditingPermissions(newPerms)
    }

    // Check if invite is expired
    const isInviteExpired = (expiresAt: string) => {
        return new Date() > new Date(expiresAt)
    }

    // Count changed permissions
    const getChangedCount = () => {
        if (!selectedDeveloper) return 0
        let count = 0
        features.forEach((f) => {
            const original = selectedDeveloper.permissions.find(p => p.feature_name === f.name)?.granted ?? false
            if (editingPermissions[f.name] !== original) count++
        })
        return count
    }

    const getStatusBadge = (status: string, expiresAt?: string) => {
        const expires = expiresAt ? new Date(expiresAt) : null
        const isExpired = expires && new Date() > expires

        if (status === "active") {
            return (
                <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-500/20 text-green-300 rounded-full text-sm">
                    <CheckCircle2 className="w-4 h-4" />
                    Active
                </span>
            )
        }
        if (status === "pending_invite") {
            return (
                <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm ${
                        isExpired
                            ? "bg-red-500/20 text-red-300"
                            : "bg-blue-500/20 text-blue-300"
                    }`}
                >
                    {isExpired ? <XCircle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                    {isExpired ? "Expired" : "Pending"}
                </span>
            )
        }
        return (
            <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-500/20 text-red-300 rounded-full text-sm">
                <XCircle className="w-4 h-4" />
                Inactive
            </span>
        )
    }

    // Summary stats
    const activeCount = developers.filter(d => d.status === "active").length
    const pendingCount = developers.filter(d => d.status === "pending_invite").length
    const inactiveCount = developers.filter(d => d.status === "inactive").length

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-[var(--color-primary)]">Loading...</div>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-[var(--color-heading)]">Junior Developers</h1>
                    <p className="text-[var(--color-text-secondary)] mt-1">Manage junior developer access and permissions</p>
                </div>
                <Button onClick={() => setShowInviteModal(true)} className="flex items-center gap-2">
                    <Plus className="w-4 h-4" />
                    Invite Developer
                </Button>
            </div>

            {/* Stats Cards */}
            {developers.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-[var(--color-secondary)] rounded-lg border border-[var(--color-glass-border)] p-4 flex items-center gap-3">
                        <div className="p-2 rounded-full bg-green-500/10">
                            <CheckCircle2 className="w-5 h-5 text-green-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{activeCount}</p>
                            <p className="text-xs text-[var(--color-text-secondary)]">Active</p>
                        </div>
                    </div>
                    <div className="bg-[var(--color-secondary)] rounded-lg border border-[var(--color-glass-border)] p-4 flex items-center gap-3">
                        <div className="p-2 rounded-full bg-blue-500/10">
                            <Clock className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{pendingCount}</p>
                            <p className="text-xs text-[var(--color-text-secondary)]">Pending Invites</p>
                        </div>
                    </div>
                    <div className="bg-[var(--color-secondary)] rounded-lg border border-[var(--color-glass-border)] p-4 flex items-center gap-3">
                        <div className="p-2 rounded-full bg-red-500/10">
                            <XCircle className="w-5 h-5 text-red-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{inactiveCount}</p>
                            <p className="text-xs text-[var(--color-text-secondary)]">Inactive</p>
                        </div>
                    </div>
                </div>
            )}

            {/* Developers Table */}
            <div className="bg-[var(--color-secondary)] rounded-lg border border-[var(--color-glass-border)] overflow-hidden">
                {developers.length === 0 ? (
                    <div className="p-8 text-center text-[var(--color-text-secondary)]">
                        <Mail className="w-12 h-12 mx-auto mb-4 opacity-50" />
                        <p className="text-lg font-medium mb-1">No junior developers invited yet</p>
                        <p className="text-sm">Click &quot;Invite Developer&quot; to add your first team member</p>
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Email</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Features</TableHead>
                                <TableHead>Invited</TableHead>
                                <TableHead>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {developers.map((dev) => (
                                <TableRow key={dev.id}>
                                    <TableCell className="font-medium">{dev.email}</TableCell>
                                    <TableCell>{dev.name || "-"}</TableCell>
                                    <TableCell>
                                        {getStatusBadge(dev.status, dev.invite_expires_at)}
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-sm">
                                            {dev.permissions.filter((p) => p.granted).length} features
                                        </span>
                                    </TableCell>
                                    <TableCell className="text-sm text-[var(--color-text-secondary)]">
                                        {new Date(dev.created_at).toLocaleDateString()}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex gap-1">
                                            {/* Edit Permissions */}
                                            <button
                                                onClick={() => openPermissionsModal(dev)}
                                                className="p-1.5 hover:bg-[var(--color-neutral)] rounded transition-colors"
                                                title="Edit permissions"
                                            >
                                                <Settings className="w-4 h-4 text-[var(--color-primary)]" />
                                            </button>

                                            {/* Toggle Status (only for active/inactive devs) */}
                                            {dev.status !== "pending_invite" && (
                                                <button
                                                    onClick={() => handleToggleStatus(dev)}
                                                    disabled={togglingStatus === dev.id}
                                                    className="p-1.5 hover:bg-[var(--color-neutral)] rounded transition-colors disabled:opacity-50"
                                                    title={dev.status === "active" ? "Deactivate" : "Activate"}
                                                >
                                                    <Power className={`w-4 h-4 ${dev.status === "active" ? "text-yellow-500" : "text-green-500"}`} />
                                                </button>
                                            )}

                                            {/* Resend Invite (only for expired pending invites) */}
                                            {dev.status === "pending_invite" && isInviteExpired(dev.invite_expires_at) && (
                                                <button
                                                    onClick={() => handleResendInvite(dev)}
                                                    disabled={resending === dev.id}
                                                    className="p-1.5 hover:bg-[var(--color-neutral)] rounded transition-colors disabled:opacity-50"
                                                    title="Resend invite"
                                                >
                                                    <RotateCcw className={`w-4 h-4 text-blue-400 ${resending === dev.id ? "animate-spin" : ""}`} />
                                                </button>
                                            )}

                                            {/* Delete */}
                                            <button
                                                onClick={() => handleDeleteDeveloper(dev.id)}
                                                className="p-1.5 hover:bg-[var(--color-neutral)] rounded transition-colors"
                                                title="Remove developer"
                                            >
                                                <Trash2 className="w-4 h-4 text-red-500" />
                                            </button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </div>

            {/* Invite Modal */}
            <Modal isOpen={showInviteModal} onClose={() => setShowInviteModal(false)} title="Invite Junior Developer">
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
                            Email Address
                        </label>
                        <input
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="developer@example.com"
                            className="w-full px-4 py-2 bg-[var(--color-secondary)] border border-[var(--color-glass-border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] text-[var(--color-body)]"
                        />
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <label className="block text-sm font-medium text-[var(--color-text-secondary)]">
                                Select Features
                            </label>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setSelectedFeatures(features.map(f => f.name))}
                                    className="text-xs text-[var(--color-primary)] hover:underline"
                                >
                                    Select All
                                </button>
                                <span className="text-xs text-[var(--color-text-secondary)]">|</span>
                                <button
                                    onClick={() => setSelectedFeatures([])}
                                    className="text-xs text-[var(--color-text-secondary)] hover:underline"
                                >
                                    Clear
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                            {features.map((feature) => (
                                <label key={feature.id} className="flex items-center gap-3 p-2 hover:bg-[var(--color-neutral)] rounded cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={selectedFeatures.includes(feature.name)}
                                        onChange={(e) => {
                                            if (e.target.checked) {
                                                setSelectedFeatures([...selectedFeatures, feature.name])
                                            } else {
                                                setSelectedFeatures(selectedFeatures.filter((f) => f !== feature.name))
                                            }
                                        }}
                                        className="w-4 h-4 rounded"
                                    />
                                    <div>
                                        <div className="text-sm font-medium text-[var(--color-body)]">{feature.label}</div>
                                        <div className="text-xs text-[var(--color-text-secondary)]">{feature.description}</div>
                                    </div>
                                </label>
                            ))}
                        </div>
                        {selectedFeatures.length > 0 && (
                            <p className="text-xs text-[var(--color-primary)] mt-2">
                                {selectedFeatures.length} feature{selectedFeatures.length > 1 ? "s" : ""} selected
                            </p>
                        )}
                    </div>

                    <div className="flex gap-2 justify-end">
                        <Button variant="outline" onClick={() => setShowInviteModal(false)} disabled={inviting}>
                            Cancel
                        </Button>
                        <Button onClick={handleSendInvite} disabled={inviting} loading={inviting}>
                            Send Invite
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Enhanced Permissions Modal */}
            <Modal
                isOpen={showPermissionsModal}
                onClose={() => setShowPermissionsModal(false)}
                title={`Manage Permissions — ${selectedDeveloper?.name || selectedDeveloper?.email}`}
            >
                <div className="space-y-4">
                    {/* Select All / Deselect All */}
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--color-glass-border)]">
                        <span className="text-sm text-[var(--color-text-secondary)]">
                            {Object.values(editingPermissions).filter(Boolean).length} of {features.length} features enabled
                        </span>
                        <div className="flex gap-2">
                            <button
                                onClick={() => handleSelectAll(true)}
                                className="text-xs text-[var(--color-primary)] hover:underline"
                            >
                                Select All
                            </button>
                            <span className="text-xs text-[var(--color-text-secondary)]">|</span>
                            <button
                                onClick={() => handleSelectAll(false)}
                                className="text-xs text-[var(--color-text-secondary)] hover:underline"
                            >
                                Deselect All
                            </button>
                        </div>
                    </div>

                    {/* Features grouped by category */}
                    <div className="space-y-3 max-h-80 overflow-y-auto">
                        {Object.entries(getFeaturesByCategory()).map(([category, categoryFeatures]) => (
                            <div key={category} className="border border-[var(--color-glass-border)] rounded-lg overflow-hidden">
                                {/* Category Header */}
                                <button
                                    onClick={() => toggleCategory(category)}
                                    className="flex items-center justify-between w-full px-3 py-2 bg-[var(--color-neutral)] hover:bg-[var(--color-neutral)]/80 transition-colors"
                                >
                                    <span className="text-sm font-semibold text-[var(--color-body)] capitalize">
                                        {category}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-[var(--color-text-secondary)]">
                                            {categoryFeatures.filter(f => editingPermissions[f.name]).length}/{categoryFeatures.length}
                                        </span>
                                        {collapsedCategories.has(category) ? (
                                            <ChevronDown className="w-4 h-4 text-[var(--color-text-secondary)]" />
                                        ) : (
                                            <ChevronUp className="w-4 h-4 text-[var(--color-text-secondary)]" />
                                        )}
                                    </div>
                                </button>

                                {/* Features List */}
                                {!collapsedCategories.has(category) && (
                                    <div className="p-1">
                                        {categoryFeatures.map((feature) => {
                                            const original = selectedDeveloper?.permissions.find(p => p.feature_name === feature.name)?.granted ?? false
                                            const changed = editingPermissions[feature.name] !== original

                                            return (
                                                <label
                                                    key={feature.id}
                                                    className={`flex items-center gap-3 p-2 rounded cursor-pointer transition-colors ${
                                                        changed
                                                            ? "bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/30"
                                                            : "hover:bg-[var(--color-neutral)]"
                                                    }`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={editingPermissions[feature.name] ?? false}
                                                        onChange={(e) => {
                                                            setEditingPermissions({
                                                                ...editingPermissions,
                                                                [feature.name]: e.target.checked,
                                                            })
                                                        }}
                                                        className="w-4 h-4 rounded"
                                                    />
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-sm font-medium text-[var(--color-body)]">
                                                                {feature.label}
                                                            </span>
                                                            {changed && (
                                                                <span className="text-[10px] px-1.5 py-0.5 bg-[var(--color-primary)]/20 text-[var(--color-primary)] rounded-full">
                                                                    changed
                                                                </span>
                                                            )}
                                                        </div>
                                                        {feature.description && (
                                                            <div className="text-xs text-[var(--color-text-secondary)] truncate">
                                                                {feature.description}
                                                            </div>
                                                        )}
                                                    </div>
                                                </label>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    {/* Footer with change count */}
                    <div className="flex items-center justify-between pt-3 border-t border-[var(--color-glass-border)]">
                        <span className="text-xs text-[var(--color-text-secondary)]">
                            {getChangedCount() > 0
                                ? `${getChangedCount()} change${getChangedCount() > 1 ? "s" : ""} pending`
                                : "No changes"
                            }
                        </span>
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setShowPermissionsModal(false)} disabled={savingPermissions}>
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSavePermissions}
                                disabled={savingPermissions || getChangedCount() === 0}
                                loading={savingPermissions}
                            >
                                Save Permissions
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>
        </div>
    )
}
