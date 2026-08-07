"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { toast } from "sonner"
import { getToken } from "@/lib/auth"
import { API_BASE_URL } from "@/lib/config"

export default function LoginPage() {
    const [email, setEmail] = useState("")
    const [loading, setLoading] = useState(false)
    const [cooldown, setCooldown] = useState(0)
    const router = useRouter()

    // If user already has a valid token, skip login and go to dashboard
    useEffect(() => {
        const token = getToken()
        if (token) {
            router.push("/dashboard")
        }
    }, [router])

    const handleRequestOtp = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)

        try {
            const res = await fetch(`${API_BASE_URL}/auth/request-otp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            })

            const data = await res.json()

            if (!res.ok) {
                if (res.status === 429) {
                    setCooldown(60)
                }
                throw new Error(data.message || "Failed to request OTP")
            }

            toast.success("OTP sent to your email")
            // Store email in sessionStorage to pass to next step without exposing in URL
            sessionStorage.setItem("auth_email", email)
            router.push("/auth/verify-otp")
        } catch (error: Error | unknown) {
            toast.error(error instanceof Error ? error.message : "Error")
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--color-background)]">
            <div className="w-full max-w-md p-8 glass-card space-y-6">
                <div className="text-center flex flex-col items-center">
                    <Image
                        src="/code_penguin_logo.png"
                        alt="CodePenguin"
                        width={200}
                        height={60}
                        className="mb-2"
                        unoptimized
                    />
                    <p className="text-[var(--color-text-secondary)] mt-2">
                        Sign in to Admin Portal
                    </p>
                </div>

                <form onSubmit={handleRequestOtp} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
                            Email Address
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-4 py-2 text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none"
                            placeholder="admin@codepenguin.com"
                        />
                    </div>
                    <Button
                        type="submit"
                        className="w-full"
                        disabled={loading || cooldown > 0}
                    >
                        {loading ? "Sending..." : cooldown > 0 ? `Wait ${cooldown}s` : "Send OTP"}
                    </Button>
                </form>
            </div>
        </div>
    )
}
