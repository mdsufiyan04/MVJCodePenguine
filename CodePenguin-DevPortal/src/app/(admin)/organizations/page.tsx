"use client"
import { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"

interface OrgUser {
    id: string
    name: string
    email: string
    role: string
    created_at?: string
    last_login?: string
}

interface Organization {
    id: string
    name: string
    slug: string
    orgType: string
    contactEmail: string
    isActive: boolean
    isApproved: boolean
    inviteStatus: "not_sent" | "pending" | "used" | "expired"
    superAdminCreated: boolean
    restrictDomain: boolean
    allowedDomains: string[]
    created_at?: string
    superAdmins?: OrgUser[]
    admins?: OrgUser[]
    totalStudents?: number
    totalUsers?: number
}

interface OrgDetail {
    organization: Organization
    users: OrgUser[]
    stats: {
        totalUsers: number
        superAdmins: number
        admins: number
        faculty: number
        students: number
    }
}

export default function OrganizationsPage() {
    const [orgs, setOrgs] = useState<Organization[]>([])
    const [loading, setLoading] = useState(true)
    const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null)
    const [orgDetail, setOrgDetail] = useState<OrgDetail | null>(null)
    const [loadingDetail, setLoadingDetail] = useState(false)
    const [searchQuery, setSearchQuery] = useState("")
    const [departments, setDepartments] = useState<{ code: string; name: string; member_count: number }[]>([])
    const [loadingDepts, setLoadingDepts] = useState(false)

    // Domain management state
    const [restrictDomain, setRestrictDomain] = useState(false)
    const [domains, setDomains] = useState<string[]>([])
    const [domainInput, setDomainInput] = useState("")
    const [savingDomains, setSavingDomains] = useState(false)

    const fetchOrgs = useCallback(async () => {
        setLoading(true)
        const token = getToken()
        if (!token) return

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/orgs`, {
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                const data = await res.json()
                setOrgs(data.organizations || [])
            } else {
                toast.error("Failed to load organizations")
            }
        } catch (error) {
            console.error("Failed to fetch organizations", error)
            toast.error("Failed to load organizations")
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchOrgs()
    }, [fetchOrgs])

    const openOrgDetail = async (org: Organization) => {
        setSelectedOrg(org)
        setRestrictDomain(org.restrictDomain ?? false)
        setDomains(org.allowedDomains ?? [])
        setDomainInput("")
        setLoadingDetail(true)
        setOrgDetail(null)

        const token = getToken()
        if (!token) return

        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/orgs/${org.id}/details`, {
                headers: { Authorization: `Bearer ${token}` }
            })
            if (res.ok) {
                const data = await res.json()
                setOrgDetail(data)
            } else {
                setOrgDetail(null)
            }
        } catch (error) {
            console.error("Failed to fetch org details", error)
        } finally {
            setLoadingDetail(false)
        }

        // Also fetch departments
        setLoadingDepts(true)
        try {
            const deptRes = await fetch(`${ADMIN_BASE_URL}/platform-admin/orgs/${org.id}/departments`, {
                headers: { Authorization: `Bearer ${token}` }
            })
            if (deptRes.ok) {
                const deptData = await deptRes.json()
                setDepartments(deptData.departments || [])
            } else {
                setDepartments([])
            }
        } catch {
            setDepartments([])
        } finally {
            setLoadingDepts(false)
        }
    }

    const closeModal = () => {
        setSelectedOrg(null)
        setOrgDetail(null)
        setDomains([])
        setDomainInput("")
        setDepartments([])
    }

    const addDomain = () => {
        const raw = domainInput.replace(/^@/, "").toLowerCase().trim()
        if (!raw) return
        if (domains.includes(raw)) {
            toast.error(`${raw} is already in the list`)
            return
        }
        // Basic domain pattern check
        if (!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(raw)) {
            toast.error("Enter a valid domain (e.g. mvjce.edu.in)")
            return
        }
        setDomains(prev => [...prev, raw])
        setDomainInput("")
    }

    const removeDomain = (domain: string) => {
        setDomains(prev => prev.filter(d => d !== domain))
    }

    const saveDomains = async () => {
        if (!selectedOrg) return
        setSavingDomains(true)
        const token = getToken()
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/orgs/${selectedOrg.id}/domains`, {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ restrictDomain, allowedDomains: domains }),
            })
            const data = await res.json()
            if (res.ok) {
                toast.success("Domain settings saved")
                // Refresh org list so the table reflects the update
                await fetchOrgs()
            } else {
                toast.error(data.message || "Failed to save domain settings")
            }
        } catch {
            toast.error("Network error while saving domains")
        } finally {
            setSavingDomains(false)
        }
    }

    const filteredOrgs = orgs.filter(org => {
        if (!searchQuery) return true
        const q = searchQuery.toLowerCase()
        return (
            org.name.toLowerCase().includes(q) ||
            org.slug.toLowerCase().includes(q) ||
            org.contactEmail.toLowerCase().includes(q) ||
            org.orgType.toLowerCase().includes(q)
        )
    })

    const activeOrgs = filteredOrgs.filter(o => o.isActive)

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
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">Organizations</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1">
                        {orgs.length} total · {activeOrgs.length} active
                    </p>
                </div>
                <div className="flex items-center space-x-2">
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search organizations..."
                        className="bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-md px-3 py-1.5 text-sm text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none w-64"
                    />
                    <Button variant="neutral" onClick={fetchOrgs}>Refresh</Button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="glass-card p-4">
                    <p className="text-xs font-medium text-[var(--color-text-secondary)] uppercase tracking-wide">Total Orgs</p>
                    <p className="text-2xl font-bold text-[var(--color-heading)] mt-1">{orgs.length}</p>
                </div>
                <div className="glass-card p-4">
                    <p className="text-xs font-medium text-[var(--color-text-secondary)] uppercase tracking-wide">Active</p>
                    <p className="text-2xl font-bold text-green-400 mt-1">{orgs.filter(o => o.isActive).length}</p>
                </div>
                <div className="glass-card p-4">
                    <p className="text-xs font-medium text-[var(--color-text-secondary)] uppercase tracking-wide">Super Admins Set</p>
                    <p className="text-2xl font-bold text-blue-400 mt-1">{orgs.filter(o => o.superAdminCreated).length}</p>
                </div>
                <div className="glass-card p-4">
                    <p className="text-xs font-medium text-[var(--color-text-secondary)] uppercase tracking-wide">Pending Invites</p>
                    <p className="text-2xl font-bold text-yellow-400 mt-1">{orgs.filter(o => o.inviteStatus === "pending").length}</p>
                </div>
            </div>

            {/* Organizations Table */}
            <div className="glass-card overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Organization</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Contact</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Invite</TableHead>
                            <TableHead>Super Admin</TableHead>
                            <TableHead>Domains</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={8} className="text-center py-8 text-[var(--color-text-secondary)]">Loading organizations...</TableCell>
                            </TableRow>
                        ) : filteredOrgs.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className="text-center py-8 text-[var(--color-text-secondary)]">
                                    {searchQuery ? "No organizations match your search." : "No approved organizations found."}
                                </TableCell>
                            </TableRow>
                        ) : (
                            filteredOrgs.map((org) => {
                                const invite = inviteStatusLabel(org.inviteStatus)
                                return (
                                    <TableRow key={org.id}>
                                        <TableCell>
                                            <div>
                                                <span className="font-medium text-[var(--color-heading)]">{org.name}</span>
                                                <span className="block text-xs text-[var(--color-text-secondary)] font-mono">{org.slug}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="capitalize">{org.orgType}</TableCell>
                                        <TableCell className="text-sm">{org.contactEmail}</TableCell>
                                        <TableCell>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${org.isActive ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                                                {org.isActive ? "Active" : "Inactive"}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${invite.color}`}>
                                                {invite.text}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${org.superAdminCreated ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
                                                {org.superAdminCreated ? "Created" : "Not Created"}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            {org.restrictDomain ? (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-500/10 text-purple-400">
                                                    {org.allowedDomains?.length ?? 0} domain{org.allowedDomains?.length !== 1 ? "s" : ""}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-[var(--color-text-secondary)]">All allowed</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" variant="neutral" onClick={() => openOrgDetail(org)} className="h-8 text-xs">
                                                View Details
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Organization Detail Modal */}
            {selectedOrg && (
                <Modal isOpen={!!selectedOrg} onClose={closeModal} title={`${selectedOrg.name} — Details`} className="max-w-3xl">
                    <div className="space-y-5">

                        {/* Org Overview */}
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Organization Name</span>
                                <span className="text-[var(--color-body)] font-medium">{selectedOrg.name}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Slug</span>
                                <span className="text-[var(--color-body)] font-mono text-xs bg-[var(--color-neutral)] px-1.5 py-0.5 rounded">{selectedOrg.slug}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Type</span>
                                <span className="text-[var(--color-body)] capitalize">{selectedOrg.orgType}</span>
                            </div>
                            <div>
                                <span className="block text-[var(--color-text-secondary)]">Contact Email</span>
                                <span className="text-[var(--color-body)]">{selectedOrg.contactEmail}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[var(--color-text-secondary)]">Status:</span>
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${selectedOrg.isActive ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                                    {selectedOrg.isActive ? "Active" : "Inactive"}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[var(--color-text-secondary)]">Super Admin:</span>
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${selectedOrg.superAdminCreated ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
                                    {selectedOrg.superAdminCreated ? "Created" : "Not Created"}
                                </span>
                            </div>
                        </div>

                        {/* ── Domain Restriction Management ───────────────────── */}
                        <div className="border-t border-[var(--color-glass-border)] pt-5">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <span className="block text-sm font-semibold text-[var(--color-heading)]">Allowed Email Domains</span>
                                    <span className="block text-xs text-[var(--color-text-secondary)] mt-0.5">
                                        Control which email domains can log in to this org&apos;s portal
                                    </span>
                                </div>
                            </div>

                            {/* Restrict toggle */}
                            <label className="flex items-center gap-3 cursor-pointer mb-4 w-fit">
                                <div
                                    onClick={() => setRestrictDomain(v => !v)}
                                    className={`relative w-10 h-5 rounded-full transition-colors duration-200 ${restrictDomain ? "bg-purple-500" : "bg-[var(--color-neutral-border)]"}`}
                                >
                                    <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${restrictDomain ? "translate-x-5" : "translate-x-0"}`} />
                                </div>
                                <span className="text-sm text-[var(--color-body)]">
                                    {restrictDomain ? "Restrict to allowed domains only" : "All email domains allowed"}
                                </span>
                            </label>

                            {/* Domain chips */}
                            {restrictDomain && (
                                <div className="space-y-3">
                                    {/* Add domain row */}
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={domainInput}
                                            onChange={e => setDomainInput(e.target.value)}
                                            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addDomain() } }}
                                            placeholder="mvjce.edu.in or @gmail.com"
                                            className="flex-1 bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-md px-3 py-1.5 text-sm text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none"
                                        />
                                        <Button variant="neutral" size="sm" onClick={addDomain} className="shrink-0">
                                            + Add
                                        </Button>
                                    </div>

                                    {/* Domain chips list */}
                                    {domains.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {domains.map(domain => (
                                                <span
                                                    key={domain}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-purple-500/10 text-purple-300 border border-purple-500/20"
                                                >
                                                    @{domain}
                                                    <button
                                                        onClick={() => removeDomain(domain)}
                                                        className="hover:text-red-400 transition-colors font-bold leading-none"
                                                        title={`Remove ${domain}`}
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-[var(--color-text-secondary)] italic">
                                            No domains added yet. With restriction on and no domains, no one can log in.
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Save button */}
                            <div className="mt-4 flex items-center gap-3">
                                <Button
                                    onClick={saveDomains}
                                    disabled={savingDomains}
                                    className="text-sm"
                                >
                                    {savingDomains ? "Saving…" : "Save Domain Settings"}
                                </Button>
                                {!restrictDomain && (
                                    <span className="text-xs text-[var(--color-text-secondary)]">
                                        Currently open — anyone can sign up
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Stats Section */}
                        {loadingDetail ? (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <p className="text-sm text-[var(--color-text-secondary)] text-center py-4">Loading organization details...</p>
                            </div>
                        ) : orgDetail ? (
                            <>
                                {/* User Stats Cards */}
                                <div className="border-t border-[var(--color-glass-border)] pt-4">
                                    <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">User Statistics</span>
                                    <div className="grid grid-cols-4 gap-3">
                                        <div className="bg-[var(--color-neutral)] rounded-lg p-3 text-center">
                                            <p className="text-xl font-bold text-[var(--color-heading)]">{orgDetail.stats.totalUsers}</p>
                                            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">Total Users</p>
                                        </div>
                                        <div className="bg-[var(--color-neutral)] rounded-lg p-3 text-center">
                                            <p className="text-xl font-bold text-blue-400">{orgDetail.stats.superAdmins}</p>
                                            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">Super Admins</p>
                                        </div>
                                        <div className="bg-[var(--color-neutral)] rounded-lg p-3 text-center">
                                            <p className="text-xl font-bold text-purple-400">{orgDetail.stats.admins}</p>
                                            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">Admins</p>
                                        </div>
                                        <div className="bg-[var(--color-neutral)] rounded-lg p-3 text-center">
                                            <p className="text-xl font-bold text-orange-400">{orgDetail.stats.faculty ?? 0}</p>
                                            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">Faculty</p>
                                        </div>
                                        <div className="bg-[var(--color-neutral)] rounded-lg p-3 text-center">
                                            <p className="text-xl font-bold text-green-400">{orgDetail.stats.students}</p>
                                            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">Students</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Super Admins List */}
                                {orgDetail.users.filter(u => u.role === 'super_admin').length > 0 && (
                                    <div className="border-t border-[var(--color-glass-border)] pt-4">
                                        <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Super Admins</span>
                                        <div className="space-y-2">
                                            {orgDetail.users.filter(u => u.role === 'super_admin').map(user => (
                                                <div key={user.id} className="flex items-center justify-between bg-[var(--color-neutral)] rounded-lg px-4 py-3">
                                                    <div>
                                                        <span className="text-sm font-medium text-[var(--color-heading)]">{user.name}</span>
                                                        <span className="block text-xs text-[var(--color-text-secondary)]">{user.email}</span>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400">Super Admin</span>
                                                        {user.last_login && (
                                                            <span className="block text-xs text-[var(--color-text-secondary)] mt-1">
                                                                Last login: {new Date(user.last_login).toLocaleDateString()}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Admins List */}
                                {orgDetail.users.filter(u => u.role === 'admin').length > 0 && (
                                    <div className="border-t border-[var(--color-glass-border)] pt-4">
                                        <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Admins</span>
                                        <div className="space-y-2">
                                            {orgDetail.users.filter(u => u.role === 'admin').map(user => (
                                                <div key={user.id} className="flex items-center justify-between bg-[var(--color-neutral)] rounded-lg px-4 py-3">
                                                    <div>
                                                        <span className="text-sm font-medium text-[var(--color-heading)]">{user.name}</span>
                                                        <span className="block text-xs text-[var(--color-text-secondary)]">{user.email}</span>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-500/10 text-purple-400">Admin</span>
                                                        {user.last_login && (
                                                            <span className="block text-xs text-[var(--color-text-secondary)] mt-1">
                                                                Last login: {new Date(user.last_login).toLocaleDateString()}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Faculty List */}
                                {orgDetail.users.filter(u => u.role === 'faculty').length > 0 && (
                                    <div className="border-t border-[var(--color-glass-border)] pt-4">
                                        <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Faculty</span>
                                        <div className="space-y-2">
                                            {orgDetail.users.filter(u => u.role === 'faculty').map(user => (
                                                <div key={user.id} className="flex items-center justify-between bg-[var(--color-neutral)] rounded-lg px-4 py-3">
                                                    <div>
                                                        <span className="text-sm font-medium text-[var(--color-heading)]">{user.name}</span>
                                                        <span className="block text-xs text-[var(--color-text-secondary)]">{user.email}</span>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-orange-500/10 text-orange-400">Faculty</span>
                                                        {user.last_login && (
                                                            <span className="block text-xs text-[var(--color-text-secondary)] mt-1">
                                                                Last login: {new Date(user.last_login).toLocaleDateString()}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Students Summary */}
                                {orgDetail.stats.students > 0 && (
                                    <div className="border-t border-[var(--color-glass-border)] pt-4">
                                        <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Students</span>
                                        <div className="bg-[var(--color-neutral)] rounded-lg px-4 py-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-sm text-[var(--color-body)]">Total enrolled students</span>
                                                <span className="text-lg font-bold text-green-400">{orgDetail.stats.students}</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Departments section */}
                                <div className="border-t border-[var(--color-glass-border)] pt-4">
                                    <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">Departments</span>
                                    {loadingDepts ? (
                                        <p className="text-xs text-[var(--color-text-secondary)] py-2">Loading departments…</p>
                                    ) : departments.length === 0 ? (
                                        <p className="text-xs text-[var(--color-text-secondary)] italic">No department data available.</p>
                                    ) : (
                                        <div className="grid grid-cols-2 gap-2">
                                            {departments.map(dept => (
                                                <div key={dept.code} className="bg-[var(--color-neutral)] rounded-lg px-4 py-3 flex items-center justify-between">
                                                    <div>
                                                        <span className="block text-sm font-medium text-[var(--color-heading)]">{dept.code}</span>
                                                        <span className="block text-xs text-[var(--color-text-secondary)] mt-0.5">{dept.name}</span>
                                                    </div>
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400">
                                                        {dept.member_count ?? 0} members
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="border-t border-[var(--color-glass-border)] pt-4">
                                <span className="block text-sm font-medium text-[var(--color-heading)] mb-3">User Statistics</span>
                                <div className="bg-[var(--color-neutral)] rounded-lg px-4 py-4 text-center">
                                    <p className="text-sm text-[var(--color-text-secondary)]">
                                        Detailed user statistics will be available once the organization detail API is implemented.
                                    </p>
                                    <p className="text-xs text-[var(--color-text-secondary)] mt-2 font-mono">
                                        GET /api/platform-admin/orgs/{selectedOrg.id}/details
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    )
}
