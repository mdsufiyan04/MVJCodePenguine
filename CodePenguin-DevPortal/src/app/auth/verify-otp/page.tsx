"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { toast } from "sonner"
import { saveAuth } from "@/lib/auth"
import { API_BASE_URL } from "@/lib/config"

export default function VerifyOtpPage() {
    const [email, setEmail] = useState("")
    const [otp, setOtp] = useState("")
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    useEffect(() => {
        const storedEmail = sessionStorage.getItem("auth_email")
        if (!storedEmail) {
            router.push("/auth")
        } else {
            setEmail(storedEmail)
        }
    }, [router])

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)

        try {
            const res = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, otp }),
            })

            const data = await res.json()

            if (!res.ok) {
                throw new Error(data.message || "Invalid OTP")
            }

            if (data.token) {
                // Check if platform admin
                if (data.user?.isPlatformAdmin) {
                    saveAuth(data.token, data.user || {}, data.organizations || [])
                    toast.success("Login successful")
                    router.push("/dashboard")
                    sessionStorage.removeItem("auth_email")
                } else {
                    toast.error("Access denied. Platform Admins only.")
                }
            } else {
                toast.error("Unexpected response from server")
            }

        } catch (error: Error | unknown) {
            if (error instanceof Error) {
                toast.error(error.message)
            } else {
                toast.error("Invalid OTP. Please try again.")
            }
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
                    <h2 className="text-xl font-semibold text-[var(--color-heading)]">
                        Verify OTP
                    </h2>
                    <p className="text-[var(--color-text-secondary)] mt-1">
                        Enter the code sent to {email}
                    </p>
                </div>

                <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
                            One-Time Password
                        </label>
                        <input
                            type="text"
                            required
                            value={otp}
                            onChange={(e) => setOtp(e.target.value)}
                            className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-4 py-2 text-[var(--color-body)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none tracking-widest text-center text-xl"
                            placeholder="123456"
                            maxLength={6}
                        />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading}>
                        {loading ? "Verifying..." : "Verify & Login"}
                    </Button>
                    <div className="text-center">
                        <button
                            type="button"
                            onClick={() => router.push("/auth")}
                            className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-primary)]"
                        >
                            Back to Email
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
