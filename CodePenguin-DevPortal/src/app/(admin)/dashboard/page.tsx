"use client"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui/Card"
import { FileText, Building2, Users, Code2, Plus } from "lucide-react"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import Link from "next/link"

export default function DashboardPage() {
    const [stats, setStats] = useState({
        totalUsers: 0,
        activeOrgs: 0,
        pendingRequests: 0,
        newDemoRequests: 0,
    })
    const [devStats, setDevStats] = useState({
        total: 0,
        active: 0,
        pending: 0,
    })
    const [isSuperAdmin, setIsSuperAdmin] = useState(false)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchStats = async () => {
            const token = getToken()
            if (!token) return

            try {
                // 1. Fetch user permissions first to determine if we should call junior-developers endpoint
                const roleRes = await fetch(`${ADMIN_BASE_URL}/platform-admin/me/dev-permissions`, {
                    headers: { Authorization: `Bearer ${token}` }
                }).catch(() => null)

                let isSuper = false
                let hasDevsPermission = false

                if (roleRes && roleRes.ok) {
                    const roleData = await roleRes.json()
                    isSuper = roleData.role === "super_admin"
                    setIsSuperAdmin(isSuper)
                    // Check if they are allowed to manage developers
                    hasDevsPermission = isSuper || (roleData.permissions && roleData.permissions.some((p: { name: string }) => p.name === "developers"))
                }

                // 2. Fetch platform stats and demo requests in parallel
                const fetchPromises = [
                    fetch(`${ADMIN_BASE_URL}/platform-admin/stats`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }),
                    fetch(`${ADMIN_BASE_URL}/demo-requests?status=new`, {
                        headers: { Authorization: `Bearer ${token}` }
                    })
                ]

                // Conditionally fetch junior-developers to avoid 403 Forbidden errors in the console
                if (hasDevsPermission) {
                    fetchPromises.push(
                        fetch(`${ADMIN_BASE_URL}/platform-admin/junior-developers`, {
                            headers: { Authorization: `Bearer ${token}` }
                        })
                    )
                }

                const [statsRes, demoRes, devsRes] = await Promise.all(fetchPromises)

                let platformStats = { totalUsers: 0, activeOrgs: 0, pendingRequests: 0 }
                let newDemoCount = 0

                if (statsRes.ok) {
                    const statsData = await statsRes.json()
                    platformStats = statsData.stats || platformStats
                }

                if (demoRes.ok) {
                    const demoData = await demoRes.json()
                    newDemoCount = demoData.pagination?.totalCount ?? (demoData.demoRequests?.length || 0)
                }

                if (devsRes && devsRes.ok) {
                    const devsData = await devsRes.json()
                    const devs = devsData.developers || []
                    setDevStats({
                        total: devs.length,
                        active: devs.filter((d: { status: string }) => d.status === "active").length,
                        pending: devs.filter((d: { status: string }) => d.status === "pending_invite").length,
                    })
                }

                setStats({
                    totalUsers: platformStats.totalUsers,
                    activeOrgs: platformStats.activeOrgs,
                    pendingRequests: platformStats.pendingRequests,
                    newDemoRequests: newDemoCount,
                })
            } catch (err) {
                console.error("Failed to fetch dashboard stats", err)
            } finally {
                setLoading(false)
            }
        }

        fetchStats()
    }, [])

    if (loading) {
        return <div className="text-[var(--color-text-secondary)]">Loading dashboard...</div>
    }

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold text-[var(--color-heading)]">Dashboard</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card className="flex items-center p-6 space-x-4 border-l-4 border-l-blue-500">
                    <div className="p-3 rounded-full bg-blue-500/10 text-blue-400">
                        <FileText className="h-8 w-8" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-[var(--color-text-secondary)]">New Demo Requests</p>
                        <p className="text-3xl font-bold text-white">{stats.newDemoRequests}</p>
                    </div>
                </Card>

                <Card className="flex items-center p-6 space-x-4 border-l-4 border-l-yellow-500">
                    <div className="p-3 rounded-full bg-yellow-500/10 text-yellow-400">
                        <Building2 className="h-8 w-8" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Pending Org Requests</p>
                        <p className="text-3xl font-bold text-white">{stats.pendingRequests}</p>
                    </div>
                </Card>

                <Card className="flex items-center p-6 space-x-4 border-l-4 border-l-green-500">
                    <div className="p-3 rounded-full bg-green-500/10 text-green-400">
                        <Building2 className="h-8 w-8" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Active Organizations</p>
                        <p className="text-3xl font-bold text-white">{stats.activeOrgs}</p>
                    </div>
                </Card>

                <Card className="flex items-center p-6 space-x-4 border-l-4 border-l-purple-500">
                    <div className="p-3 rounded-full bg-purple-500/10 text-purple-400">
                        <Users className="h-8 w-8" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Total Users</p>
                        <p className="text-3xl font-bold text-white">{stats.totalUsers}</p>
                    </div>
                </Card>
            </div>

            {/* Junior Developers Summary — always visible to super admins */}
            {isSuperAdmin && (
                <div>
                    <h2 className="text-lg font-semibold text-[var(--color-heading)] mb-3">Team</h2>

                    {devStats.total === 0 ? (
                        /* Empty state — prompt admin to invite first developer */
                        <Link href="/developers">
                            <Card className="flex items-center justify-between p-6 border-l-4 border-l-cyan-500 border-dashed hover:bg-[var(--color-neutral)] transition-colors cursor-pointer group">
                                <div className="flex items-center space-x-4">
                                    <div className="p-3 rounded-full bg-cyan-500/10 text-cyan-400">
                                        <Code2 className="h-8 w-8" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-white">Junior Developers</p>
                                        <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                                            No developers invited yet — click to invite your first team member
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 px-4 py-2 bg-cyan-500/10 text-cyan-400 rounded-lg text-sm font-medium group-hover:bg-cyan-500/20 transition-colors">
                                    <Plus className="w-4 h-4" />
                                    Invite Developer
                                </div>
                            </Card>
                        </Link>
                    ) : (
                        /* Populated state — show stats summary */
                        <Link href="/developers">
                            <Card className="flex items-center justify-between p-6 border-l-4 border-l-cyan-500 hover:bg-[var(--color-neutral)] transition-colors cursor-pointer">
                                <div className="flex items-center space-x-4">
                                    <div className="p-3 rounded-full bg-cyan-500/10 text-cyan-400">
                                        <Code2 className="h-8 w-8" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Junior Developers</p>
                                        <p className="text-3xl font-bold text-white">{devStats.total}</p>
                                    </div>
                                </div>
                                <div className="flex gap-4 text-sm">
                                    <div className="text-center">
                                        <p className="text-green-400 font-semibold">{devStats.active}</p>
                                        <p className="text-xs text-[var(--color-text-secondary)]">Active</p>
                                    </div>
                                    <div className="text-center">
                                        <p className="text-blue-400 font-semibold">{devStats.pending}</p>
                                        <p className="text-xs text-[var(--color-text-secondary)]">Pending</p>
                                    </div>
                                </div>
                            </Card>
                        </Link>
                    )}
                </div>
            )}
        </div>
    )
}
