"use client"

import { useEffect, useState } from "react"
import { User, Shield, Code2 } from "lucide-react"
import { getToken } from "@/lib/auth"
import { API_BASE_URL, ADMIN_BASE_URL } from "@/lib/config"

interface UserInfo {
    name: string
    email: string
    role: "super_admin" | "junior_developer" | "user"
}

export function TopHeader() {
    const [userInfo, setUserInfo] = useState<UserInfo>({
        name: "",
        email: "",
        role: "user",
    })

    useEffect(() => {
        const fetchUserInfo = async () => {
            const token = getToken()
            if (!token) return

            try {
                // Fetch user profile and dev role in parallel
                const [meRes, devRes] = await Promise.all([
                    fetch(`${API_BASE_URL}/auth/me`, {
                        headers: { Authorization: `Bearer ${token}` },
                    }),
                    fetch(`${ADMIN_BASE_URL}/platform-admin/me/dev-permissions`, {
                        headers: { Authorization: `Bearer ${token}` },
                    }),
                ])

                let name = ""
                let email = ""
                let role: UserInfo["role"] = "user"

                if (meRes.ok) {
                    const meData = await meRes.json()
                    name = meData.user?.name || ""
                    email = meData.user?.email || ""
                }

                if (devRes.ok) {
                    const devData = await devRes.json()
                    role = devData.role || "user"
                }

                setUserInfo({ name, email, role })
            } catch (err) {
                console.error("Failed to fetch user info:", err)
            }
        }

        fetchUserInfo()
    }, [])

    const getRoleBadge = () => {
        if (userInfo.role === "super_admin") {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-500/20 text-purple-300 rounded-full text-xs font-medium">
                    <Shield className="w-3 h-3" />
                    Platform Admin
                </span>
            )
        }
        if (userInfo.role === "junior_developer") {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-500/20 text-blue-300 rounded-full text-xs font-medium">
                    <Code2 className="w-3 h-3" />
                    Developer
                </span>
            )
        }
        return null
    }

    return (
        <header className="flex h-16 items-center justify-between px-8 border-b border-[var(--color-glass-border)] bg-transparent">
            <div className="flex items-center gap-3">
                {getRoleBadge()}
            </div>
            <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-3">
                    <div className="text-right hidden sm:block">
                        <p className="text-sm font-medium text-white">
                            {userInfo.name || "Loading..."}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                            {userInfo.email || ""}
                        </p>
                    </div>
                    <div className="h-10 w-10 rounded-full bg-[var(--color-secondary)] border border-[var(--color-glass-border)] flex items-center justify-center text-white">
                        {userInfo.name ? (
                            <span className="text-sm font-bold">
                                {userInfo.name.charAt(0).toUpperCase()}
                            </span>
                        ) : (
                            <User className="h-5 w-5" />
                        )}
                    </div>
                </div>
            </div>
        </header>
    )
}
