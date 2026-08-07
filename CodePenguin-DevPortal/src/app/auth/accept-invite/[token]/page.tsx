"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter, useParams } from "next/navigation"
import Image from "next/image"
import { Button } from "@/components/ui/Button"
import { toast } from "sonner"
import { saveAuth } from "@/lib/auth"
import { API_BASE_URL } from "@/lib/config"
import { Mail, CheckCircle2, AlertCircle, Loader2, KeyRound, ArrowRight } from "lucide-react"

interface DeveloperInvite {
    id: string
    email: string
    role: string
    grantedFeatures: Array<{
        id: string
        name: string
        label: string
        route: string
        icon: string
        category: string
    }>
}

interface VerifyResponse {
    success: boolean
    developer?: DeveloperInvite
    error?: string
}

type Step = "verify" | "send-otp" | "enter-otp" | "success"

export default function AcceptInvitePage() {
    const router = useRouter()
    const params = useParams()
    const token = params.token as string

    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [developer, setDeveloper] = useState<DeveloperInvite | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [step, setStep] = useState<Step>("verify")

    const [name, setName] = useState("")
    const [otp, setOtp] = useState(["", "", "", "", "", ""])
    const inputRefs = useRef<(HTMLInputElement | null)[]>([])
    const [otpSent, setOtpSent] = useState(false)
    const [cooldown, setCooldown] = useState(0)

    // Cooldown timer
    useEffect(() => {
        if (cooldown <= 0) return
        const t = setInterval(() => setCooldown((c) => c - 1), 1000)
        return () => clearInterval(t)
    }, [cooldown])

    // Auto-focus first OTP box when step changes
    useEffect(() => {
        if (step === "enter-otp") {
            setTimeout(() => inputRefs.current[0]?.focus(), 50)
        }
    }, [step])

    // Verify invite token on mount
    useEffect(() => {
        const verifyInvite = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/auth/developer-invite/verify/${token}`)
                const data = (await res.json()) as VerifyResponse
                if (!data.success) {
                    setError(data.error || "Invalid or expired invite")
                    setLoading(false)
                    return
                }
                setDeveloper(data.developer || null)
                setName(data.developer?.email.split("@")[0] || "")
                setStep("send-otp")
                setLoading(false)
            } catch {
                setError("Failed to verify invite link")
                setLoading(false)
            }
        }
        if (token) verifyInvite()
    }, [token])

    // OTP box handlers
    const handleOtpChange = (index: number, value: string) => {
        if (value.length > 1) {
            const digits = value.replace(/\D/g, "").slice(0, 6).split("")
            const newOtp = [...otp]
            digits.forEach((d, i) => { if (index + i < 6) newOtp[index + i] = d })
            setOtp(newOtp)
            inputRefs.current[Math.min(index + digits.length, 5)]?.focus()
            return
        }
        if (!/^\d*$/.test(value)) return
        const newOtp = [...otp]
        newOtp[index] = value
        setOtp(newOtp)
        if (value && index < 5) inputRefs.current[index + 1]?.focus()
    }

    const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Backspace" && !otp[index] && index > 0) {
            inputRefs.current[index - 1]?.focus()
        }
    }

    // Send OTP
    const handleSendOtp = async () => {
        setSubmitting(true)
        try {
            const res = await fetch(`${API_BASE_URL}/auth/developer-invite/send-otp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token }),
            })
            const data = await res.json()
            if (!res.ok) {
                // Already accepted → redirect to login
                if (data.alreadyAccepted) {
                    toast.info("This invite was already accepted. Redirecting to login...")
                    setTimeout(() => router.push("/auth"), 2000)
                    return
                }
                // Server-side cooldown — use server's wait time
                if (res.status === 429) {
                    const match = data.error?.match(/(\d+) second/)
                    setCooldown(match ? parseInt(match[1]) : 60)
                }
                toast.error(data.error || "Failed to send OTP")
                return
            }
            toast.success("OTP sent! Check your email.")
            setOtpSent(true)
            setStep("enter-otp")
            setCooldown(60)
        } catch {
            toast.error("Network error. Please check your connection.")
        } finally {
            setSubmitting(false)
        }
    }

    // Accept with OTP
    const handleAcceptWithOtp = async (e: React.FormEvent) => {
        e.preventDefault()
        const otpString = otp.join("")
        if (otpString.length !== 6) { toast.error("Please enter all 6 digits"); return }
        if (!name.trim()) { toast.error("Please enter your name"); return }

        setSubmitting(true)
        try {
            const res = await fetch(`${API_BASE_URL}/auth/developer-invite/accept-otp`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, otp: otpString, name }),
            })
            const data = await res.json()
            if (!res.ok) {
                toast.error(data.error || "Invalid OTP. Please try again.")
                setOtp(["", "", "", "", "", ""])
                setTimeout(() => inputRefs.current[0]?.focus(), 50)
                // OTP expired or already used — go back to send step so they can get a fresh one
                if (data.error?.includes("expired") || data.error?.includes("used") || data.error?.includes("No OTP")) {
                    setStep("send-otp")
                    setOtpSent(false)
                    setCooldown(0)
                }
                return
            }
            saveAuth(data.token, { id: data.userId, email: data.email || developer?.email || "", name, isPlatformAdmin: true }, [])
            setStep("success")
            setTimeout(() => router.push("/dashboard"), 2000)
        } catch {
            toast.error("Network error. Please check your connection.")
        } finally {
            setSubmitting(false)
        }
    }

    // ── Loading ─────────────────────────────────────────────
    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-[var(--color-background)]">
                <div className="text-center space-y-3">
                    <Loader2 className="w-10 h-10 mx-auto animate-spin text-[var(--color-primary)]" />
                    <p className="text-sm text-[var(--color-text-secondary)]">Verifying your invite...</p>
                </div>
            </div>
        )
    }

    // ── Error ───────────────────────────────────────────────
    if (error || !developer) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-[var(--color-background)] p-4">
                <div className="w-full max-w-sm text-center glass-card p-8 space-y-4">
                    <div className="w-14 h-14 bg-red-500/10 rounded-full flex items-center justify-center mx-auto">
                        <AlertCircle className="w-7 h-7 text-red-400" />
                    </div>
                    <h1 className="text-xl font-bold text-[var(--color-heading)]">Invalid Invite</h1>
                    <p className="text-sm text-[var(--color-text-secondary)]">
                        {error || "This invite link is invalid or has expired."}
                    </p>
                    <Button onClick={() => router.push("/auth")} className="w-full">Back to Login</Button>
                </div>
            </div>
        )
    }

    // ── Success ─────────────────────────────────────────────
    if (step === "success") {
        return (
            <div className="flex items-center justify-center min-h-screen bg-[var(--color-background)] p-4">
                <div className="w-full max-w-sm text-center glass-card p-10 space-y-4">
                    <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-8 h-8 text-green-400" />
                    </div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">You're in! 🎉</h1>
                    <p className="text-sm text-[var(--color-text-secondary)]">
                        Account activated. Taking you to the dashboard...
                    </p>
                    <Loader2 className="animate-spin w-5 h-5 mx-auto text-[var(--color-primary)]" />
                </div>
            </div>
        )
    }

    // ── Main ────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-[var(--color-background)] flex items-center justify-center p-4">
            <div className="w-full max-w-md glass-card p-8 space-y-6">

                {/* Logo */}
                <div className="flex flex-col items-center text-center space-y-2">
                    <Image
                        src="/code_penguin_logo.png"
                        alt="CodePenguin"
                        width={180}
                        height={54}
                        unoptimized
                        priority
                    />
                    <p className="text-sm text-[var(--color-text-secondary)]">
                        You've been invited to join the developer team
                    </p>
                </div>

                {/* Granted features — compact badges */}
                {developer.grantedFeatures.length > 0 && (
                    <div className="flex flex-wrap gap-2 justify-center">
                        {developer.grantedFeatures.map((f) => (
                            <span
                                key={f.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/20"
                            >
                                <CheckCircle2 className="w-3 h-3" />
                                {f.label}
                            </span>
                        ))}
                    </div>
                )}

                <hr className="border-[var(--color-glass-border)]" />

                {step === "send-otp" && (
                    <div className="space-y-4">
                        {/* Email */}
                        <div>
                            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5 uppercase tracking-wider">
                                Email
                            </label>
                            <div className="flex items-center gap-2.5 px-4 py-2.5 bg-[var(--color-neutral)] rounded-lg border border-[var(--color-glass-border)]">
                                <Mail className="w-4 h-4 text-[var(--color-text-secondary)] shrink-0" />
                                <span className="text-sm text-[var(--color-body)] truncate">{developer.email}</span>
                            </div>
                        </div>

                        {/* Name */}
                        <div>
                            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5 uppercase tracking-wider">
                                Your Name
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Full name"
                                className="w-full px-4 py-2.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] text-[var(--color-body)]"
                            />
                        </div>

                        <Button onClick={handleSendOtp} loading={submitting} className="w-full">
                            <KeyRound className="w-4 h-4" />
                            Send OTP to My Email
                            <ArrowRight className="w-4 h-4 ml-auto" />
                        </Button>
                    </div>
                )}

                {step === "enter-otp" && (
                    <form onSubmit={handleAcceptWithOtp} className="space-y-5">
                        <div className="text-center space-y-1">
                            <p className="text-sm font-medium text-[var(--color-body)]">Enter the 6-digit code sent to</p>
                            <p className="text-sm text-[var(--color-primary)] font-medium">{developer.email}</p>
                        </div>

                        {/* 6-box OTP */}
                        <div className="flex gap-2.5 justify-center">
                            {otp.map((digit, i) => (
                                <input
                                    key={i}
                                    ref={(el) => { inputRefs.current[i] = el }}
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={digit}
                                    onChange={(e) => handleOtpChange(i, e.target.value)}
                                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                                    disabled={submitting}
                                    className="w-12 h-14 text-center text-2xl font-bold bg-[var(--color-surface)] border-2 border-[var(--color-border)] rounded-xl focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/25 text-[var(--color-body)] transition-all disabled:opacity-50 caret-transparent"
                                />
                            ))}
                        </div>

                        {/* Resend */}
                        <div className="text-center">
                            {cooldown > 0 ? (
                                <span className="text-xs text-[var(--color-text-secondary)]">
                                    Resend OTP in <span className="font-medium text-[var(--color-body)]">{cooldown}s</span>
                                </span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleSendOtp}
                                    disabled={submitting}
                                    className="text-xs text-[var(--color-primary)] hover:underline disabled:opacity-40"
                                >
                                    Resend OTP
                                </button>
                            )}
                        </div>

                        <Button
                            type="submit"
                            loading={submitting}
                            disabled={otp.join("").length !== 6}
                            className="w-full"
                        >
                            Activate My Account
                        </Button>

                        <button
                            type="button"
                            onClick={() => { setStep("send-otp"); setOtp(["", "", "", "", "", ""]) }}
                            className="w-full text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-body)] transition-colors"
                        >
                            ← Change name or go back
                        </button>
                    </form>
                )}

                <p className="text-xs text-[var(--color-text-secondary)] text-center">
                    By accepting, you agree to CodePenguin&apos;s policies and guidelines.
                </p>
            </div>
        </div>
    )
}
