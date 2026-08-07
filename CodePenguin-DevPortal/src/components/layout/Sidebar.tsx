"use client"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LayoutDashboard, FileText, Building2, Users, BookMarked, BookOpen, ClipboardList, LogOut, Sparkles, Code2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useState, useEffect } from "react"
import { getToken, logout } from "@/lib/auth"
import { ADMIN_BASE_URL } from "@/lib/config"

const allNavigation = [
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Developers", href: "/developers", icon: Code2 },
    { name: "Demo Requests", href: "/demo-requests", icon: FileText },
    { name: "Organization Requests", href: "/org-requests", icon: Building2 },
    { name: "Organizations", href: "/organizations", icon: Users },
    { name: "Subjects", href: "/subjects", icon: BookMarked },
    { name: "Question Builder", href: "/question-builder", icon: Sparkles },
    { name: "Question Bank", href: "/questions", icon: BookOpen },
    { name: "Assessments", href: "/assessments", icon: ClipboardList },
]

interface Permission {
    name: string
    label: string
    route: string
}

export function Sidebar() {
    const pathname = usePathname()
    const router = useRouter()
    const [visibleNav, setVisibleNav] = useState(allNavigation)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchPermissions = async () => {
            const token = getToken()
            if (!token) return

            try {
                const res = await fetch(`${ADMIN_BASE_URL}/platform-admin/me/dev-permissions`, {
                    headers: { Authorization: `Bearer ${token}` },
                })

                if (res.ok) {
                    const data = await res.json()
                    
                    // If role is super_admin, show all navigation
                    if (data.role === "super_admin") {
                        setVisibleNav(allNavigation)
                    } 
                    // If role is junior_developer, filter by permissions
                    else if (data.role === "junior_developer" && data.permissions) {
                        const permittedRoutes = data.permissions.map((p: Permission) => p.route)
                        const filteredNav = allNavigation.filter((item) => 
                            item.href === "/dashboard" || // Dashboard always visible
                            permittedRoutes.includes(item.href)
                        )
                        setVisibleNav(filteredNav)
                    }
                } else {
                    // On error, show only dashboard for safety
                    setVisibleNav(allNavigation.filter(item => item.href === "/dashboard"))
                }
            } catch (error) {
                console.error("Failed to fetch permissions:", error)
                // On error, show only dashboard for safety
                setVisibleNav(allNavigation.filter(item => item.href === "/dashboard"))
            } finally {
                setLoading(false)
            }
        }

        fetchPermissions()
    }, [])

    const handleLogout = () => {
        logout()
        router.push("/auth")
    }

    return (
        <div className="flex h-screen w-60 flex-col bg-[var(--color-secondary)] border-r border-[var(--color-glass-border)]">
            <div className="flex h-16 items-center px-6 border-b border-[var(--color-glass-border)]">
                <span className="text-xl font-bold text-white">CodePenguin</span>
            </div>
            <nav className="flex-1 space-y-1 px-2 py-4 overflow-y-auto">
                {visibleNav.map((item) => {
                    const isActive = pathname === item.href
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            className={cn(
                                "group flex items-center px-4 py-3 text-sm font-medium rounded-r-md border-l-4 transition-all duration-200",
                                isActive
                                    ? "bg-[var(--color-sidebar-active-bg)] border-[var(--color-sidebar-active-border)] text-white"
                                    : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-neutral)] hover:text-white"
                            )}
                        >
                            <item.icon
                                className={cn("mr-3 h-5 w-5 flex-shrink-0", isActive ? "text-[var(--color-primary)]" : "text-[var(--color-text-secondary)] group-hover:text-white")}
                            />
                            {item.name}
                        </Link>
                    )
                })}
            </nav>
            <div className="p-4 border-t border-[var(--color-glass-border)]">
                <button 
                    onClick={handleLogout}
                    className="flex w-full items-center px-4 py-3 text-sm font-medium text-[var(--color-text-secondary)] hover:text-white transition-colors rounded-r-md hover:bg-[var(--color-neutral)]"
                >
                    <LogOut className="mr-3 h-5 w-5" />
                    Logout
                </button>
            </div>
        </div>
    )
}
