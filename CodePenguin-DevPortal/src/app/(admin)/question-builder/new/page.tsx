"use client"

import { useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/Button"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import {
    Camera, Link2, FileText, ArrowLeft, Sparkles,
    CheckCircle2, Loader2, ChevronRight
} from "lucide-react"

type Mode = "url" | "text" | "screenshot"

const STEP_LABELS = ["Rephrasing Problem", "Generating Test Cases", "Writing Code Templates & Solutions"]

export default function NewQuestionPage() {
    const router = useRouter()
    const token = getToken()
    const fileRef = useRef<HTMLInputElement>(null)

    const [mode, setMode] = useState<Mode>("url")
    const [url, setUrl] = useState("")
    const [text, setText] = useState("")
    const [file, setFile] = useState<File | null>(null)
    const [filePreview, setFilePreview] = useState<string | null>(null)

    const [generating, setGenerating] = useState(false)
    const [currentStep, setCurrentStep] = useState(-1)

    const handleFileChange = (f: File) => {
        if (!f.type.startsWith("image/")) return toast.error("Only image files supported")
        setFile(f)
        const reader = new FileReader()
        reader.onload = e => setFilePreview(e.target?.result as string)
        reader.readAsDataURL(f)
    }

    const canGenerate =
        (mode === "url" && url.trim()) ||
        (mode === "text" && text.trim().length > 30) ||
        (mode === "screenshot" && file)

    const handleGenerate = async () => {
        if (!canGenerate) return
        setGenerating(true)
        setCurrentStep(0)

        // Simulate visible step progression (Gemini is actually one call)
        const stepTimer = setInterval(() => {
            setCurrentStep(prev => {
                if (prev < STEP_LABELS.length - 1) return prev + 1
                clearInterval(stepTimer)
                return prev
            })
        }, 3500)

        try {
            let body: Record<string, string> = {}

            if (mode === "url") {
                body = { mode: "url", content: url.trim() }
            } else if (mode === "text") {
                body = { mode: "text", content: text.trim() }
            } else if (mode === "screenshot" && file) {
                const reader = new FileReader()
                const base64 = await new Promise<string>((resolve, reject) => {
                    reader.onload = e => resolve((e.target?.result as string).split(",")[1])
                    reader.onerror = reject
                    reader.readAsDataURL(file)
                })
                body = { mode: "screenshot", content: base64, mime_type: file.type }
            }

            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/ai-import`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify(body),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.message || "Generation failed")

            clearInterval(stepTimer)
            setCurrentStep(STEP_LABELS.length) // all done

            // Store in session and navigate to preview
            sessionStorage.setItem("qb_question", JSON.stringify(data.question))
            sessionStorage.removeItem("qb_validation_report")

            await new Promise(r => setTimeout(r, 600)) // brief pause to show completion
            router.push("/question-builder/preview")
        } catch (err) {
            clearInterval(stepTimer)
            setCurrentStep(-1)
            toast.error(err instanceof Error ? err.message : "Generation failed — try again")
        } finally {
            setGenerating(false)
        }
    }

    return (
        <div className="max-w-2xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-center gap-3">
                <button
                    onClick={() => router.push("/question-builder")}
                    className="p-2 rounded-xl hover:bg-[var(--color-neutral-border)]/30 text-[var(--color-text-secondary)] transition-colors"
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">New Question</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                        Provide a source — AI will rephrase, generate test cases, and write code
                    </p>
                </div>
            </div>

            {/* Mode picker */}
            <div className="glass-card p-6 space-y-6">
                <div className="grid grid-cols-3 gap-3">
                    {([
                        { id: "url",        icon: <Link2 className="w-6 h-6" />,    label: "Paste URL",       desc: "LeetCode, HackerRank, any problem page" },
                        { id: "text",       icon: <FileText className="w-6 h-6" />, label: "Paste Text",      desc: "Copy-paste the problem statement" },
                        { id: "screenshot", icon: <Camera className="w-6 h-6" />,   label: "Upload Screenshot", desc: "PNG, JPG, or WebP image" },
                    ] as const).map(m => (
                        <button
                            key={m.id}
                            type="button"
                            onClick={() => setMode(m.id)}
                            className={`flex flex-col items-center gap-2.5 p-5 rounded-2xl border-2 transition-all duration-200 text-center ${
                                mode === m.id
                                    ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 shadow-[0_0_20px_var(--color-primary)/20]"
                                    : "border-[var(--color-neutral-border)]/60 hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-primary)]/5"
                            }`}
                        >
                            <div className={`transition-colors ${mode === m.id ? "text-[var(--color-primary)]" : "text-[var(--color-text-secondary)]"}`}>
                                {m.icon}
                            </div>
                            <div>
                                <p className={`text-sm font-semibold ${mode === m.id ? "text-[var(--color-heading)]" : "text-[var(--color-body)]"}`}>{m.label}</p>
                                <p className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">{m.desc}</p>
                            </div>
                        </button>
                    ))}
                </div>

                {/* Input area */}
                <div className="space-y-4">
                    {mode === "url" && (
                        <div>
                            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-2">Problem URL</label>
                            <input
                                type="url"
                                value={url}
                                onChange={e => setUrl(e.target.value)}
                                placeholder="https://leetcode.com/problems/two-sum/"
                                className="w-full px-4 py-3 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                            />
                            <p className="text-[10px] text-[var(--color-text-secondary)] mt-2">
                                Supports LeetCode, HackerRank, Codeforces, GeeksForGeeks, and most other problem pages
                            </p>
                        </div>
                    )}

                    {mode === "text" && (
                        <div>
                            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-2">Problem Statement</label>
                            <textarea
                                value={text}
                                onChange={e => setText(e.target.value)}
                                placeholder="Paste the full problem statement here — title, description, constraints, examples, input/output format..."
                                rows={8}
                                className="w-full px-4 py-3 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 resize-none"
                            />
                            <p className="text-[10px] text-[var(--color-text-secondary)] mt-2">
                                {text.length} characters · minimum 30 required
                            </p>
                        </div>
                    )}

                    {mode === "screenshot" && (
                        <div>
                            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-2">Problem Screenshot</label>
                            {filePreview ? (
                                <div className="relative group">
                                    <img
                                        src={filePreview}
                                        alt="Problem screenshot"
                                        className="w-full max-h-64 object-contain rounded-xl border border-[var(--color-neutral-border)] bg-[var(--color-background)]"
                                    />
                                    <button
                                        onClick={() => { setFile(null); setFilePreview(null) }}
                                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-500/20 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => fileRef.current?.click()}
                                    className="w-full flex flex-col items-center gap-3 py-12 rounded-xl border-2 border-dashed border-[var(--color-neutral-border)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary)]/5 transition-all"
                                >
                                    <Camera className="w-8 h-8 text-[var(--color-text-secondary)]" />
                                    <div className="text-center">
                                        <p className="text-sm font-medium text-[var(--color-body)]">Click to upload screenshot</p>
                                        <p className="text-xs text-[var(--color-text-secondary)] mt-1">PNG, JPG, WebP · up to 10MB</p>
                                    </div>
                                </button>
                            )}
                            <input
                                ref={fileRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={e => { const f = e.target.files?.[0]; if (f) handleFileChange(f) }}
                            />
                        </div>
                    )}
                </div>

                {/* Progress stepper — shown during generation */}
                {generating && (
                    <div className="space-y-3 pt-2">
                        <div className="h-px bg-[var(--color-neutral-border)]" />
                        <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Generation Progress</p>
                        <div className="space-y-2.5">
                            {STEP_LABELS.map((label, i) => {
                                const done = i < currentStep
                                const active = i === currentStep
                                return (
                                    <div key={label} className={`flex items-center gap-3 transition-all duration-500 ${done || active ? "opacity-100" : "opacity-30"}`}>
                                        <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-300 ${
                                            done   ? "bg-green-500/20 text-green-400"
                                          : active ? "bg-[var(--color-primary)]/20 text-[var(--color-primary)]"
                                          : "bg-[var(--color-neutral-border)]/50 text-[var(--color-text-secondary)]"
                                        }`}>
                                            {done ? <CheckCircle2 className="w-3.5 h-3.5" />
                                                  : active ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                  : <span className="text-[10px] font-bold">{i + 1}</span>}
                                        </div>
                                        <p className={`text-sm ${done ? "text-green-400 line-through opacity-70" : active ? "text-[var(--color-body)] font-medium" : "text-[var(--color-text-secondary)]"}`}>
                                            {label}
                                        </p>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}

                {/* Generate button */}
                {!generating && (
                    <Button
                        type="button"
                        onClick={handleGenerate}
                        disabled={!canGenerate}
                        className="w-full py-3 text-base"
                    >
                        <Sparkles className="w-5 h-5 mr-2" />
                        Generate Question with AI
                        <ChevronRight className="w-4 h-4 ml-2" />
                    </Button>
                )}

                <p className="text-[10px] text-center text-[var(--color-text-secondary)]">
                    Powered by DeepSeek R1 · Problem is rephrased for originality · No data leaves CodePenguin servers
                </p>
            </div>
        </div>
    )
}
