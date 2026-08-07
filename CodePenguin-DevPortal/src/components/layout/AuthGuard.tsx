"use client"
import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { getToken, removeToken } from "@/lib/auth"
import { API_BASE_URL, ADMIN_BASE_URL } from "@/lib/config"
import { ADMIN_ONLY_ROUTES, ALWAYS_ACCESSIBLE_ROUTES } from "@/constants/permissions"
import { toast } from "sonner"

interface DevPermission {
    name: string
    label: string
    route: string
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
    const [authorized, setAuthorized] = useState(false)
    const [loading, setLoading] = useState(true)
    const router = useRouter()
    const pathname = usePathname()

    useEffect(() => {
        const checkAuth = async () => {
            const token = getToken()
            if (!token) {
                setLoading(false)
                router.push("/auth")
                return
            }

            try {
                // Step 1: Verify JWT is valid
                const res = await fetch(`${API_BASE_URL}/auth/me`, {
                    headers: { Authorization: `Bearer ${token}` },
                })

                if (!res.ok) {
                    throw new Error("Unauthorized")
                }

                const data = await res.json()

                if (!data.user?.isPlatformAdmin) {
                    // Not a platform admin at all — redirect to login
                    removeToken()
                    router.push("/auth")
                    return
                }

                // Step 2: Check developer permissions for feature-level access
                try {
                    const devRes = await fetch(`${ADMIN_BASE_URL}/platform-admin/me/dev-permissions`, {
                        headers: { Authorization: `Bearer ${token}` },
                    })

                    if (devRes.ok) {
                        const devData = await devRes.json()

                        // Super admin — full access to everything
                        if (devData.role === "super_admin") {
                            setAuthorized(true)
                            setLoading(false)
                            return
                        }

                        // Junior developer — check route-level access
                        if (devData.role === "junior_developer") {
                            if (devData.status !== "active") {
                                removeToken()
                                router.push("/auth")
                                return
                            }

                            // Always allow dashboard
                            if (ALWAYS_ACCESSIBLE_ROUTES.some(r => pathname.startsWith(r))) {
                                setAuthorized(true)
                                setLoading(false)
                                return
                            }

                            // Block admin-only routes for junior devs
                            if (ADMIN_ONLY_ROUTES.some(r => pathname.startsWith(r))) {
                                toast.error("You don't have access to this page")
                                router.push("/dashboard")
                                setLoading(false)
                                return
                            }

                            // Check if current route is in permitted features
                            const permittedRoutes = (devData.permissions || []).map((p: DevPermission) => p.route)
                            const currentRouteBase = "/" + pathname.split("/").filter(Boolean)[0]
                            
                            if (permittedRoutes.includes(currentRouteBase)) {
                                setAuthorized(true)
                                setLoading(false)
                                return
                            }

                            // Route not permitted — redirect to dashboard
                            toast.error("You don't have access to this page")
                            router.push("/dashboard")
                            setLoading(false)
                            return
                        }
                    }
                } catch (devErr) {
                    console.error("Error checking developer permissions:", devErr)
                }

                // Fallback — if we can't determine role, deny access
                removeToken()
                router.push("/auth")
            } catch (error) {
                removeToken()
                router.push("/auth")
            } finally {
                setLoading(false)
            }
        }

        checkAuth()
    }, [router, pathname])

    if (loading) {
        return (
            <div className="flex items-center justify-center h-screen bg-[var(--color-background)]">
                <div className="animate-pulse text-[var(--color-primary)] text-xl font-medium">Verifying Access...</div>
            </div>
        )
    }

    if (!authorized) return null

    return <>{children}</>
}
