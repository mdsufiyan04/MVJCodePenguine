"use client"

import { useState, useEffect, useCallback, useRef, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import { toast } from "sonner"
import { Button } from "@/components/ui/Button"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import {
    ArrowLeft, CheckCircle2, XCircle, AlertTriangle, Loader2,
    Sparkles, Save, Play, Wrench, ChevronDown, ChevronUp,
    Shield, RotateCcw
} from "lucide-react"

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false })

// ── Types ─────────────────────────────────────────────────────────────────────

type LangId = "python" | "cpp" | "java" | "c" | "javascript"

const LANGS: { id: LangId; label: string; monaco: string }[] = [
    { id: "python",     label: "Python",     monaco: "python"     },
    { id: "cpp",        label: "C++",        monaco: "cpp"        },
    { id: "java",       label: "Java",       monaco: "java"       },
    { id: "c",          label: "C",          monaco: "c"          },
    { id: "javascript", label: "JavaScript", monaco: "javascript" },
]

interface TestCase { input: string; expected_output: string; is_hidden: boolean; explanation?: string }
interface LangTemplate { header: string; body: string; footer: string }
interface Question {
    title: string; description: string; difficulty: string; tags: string[]
    constraints: string; input_format: string; output_format: string
    cpu_time_limit: number; memory_limit: number; default_marks: number
    test_cases: TestCase[]
    language_templates: Record<LangId, LangTemplate>
    solution_code_per_lang: Record<LangId, string>
    editorial?: string
    topic?: string
    source_lc_id?: number | null
}
interface ValidationReport {
    can_save: boolean; overall_status: string; summary: string
    syntax_checks: Record<string, { passed: boolean | null; skipped?: boolean; error?: string }>
    solution_checks: Record<string, { skipped?: boolean; all_passed?: boolean; passed_count?: number; total_count?: number; results?: Array<{ test_index: number; passed: boolean; expected: string; got: string; status: string }> }>
    edge_case_checks: { skipped?: boolean; any_crash?: boolean; language_used?: string; checks?: Record<string, { crashed: boolean; status: string }> }
    copyright_check: { skipped?: boolean; risk_score?: number; is_risky?: boolean; analysis?: string; suggested_titles?: string[] }
}

// ── Validation steps ──────────────────────────────────────────────────────────

const VALIDATION_STEPS = ["Syntax & Compile", "Solution Correctness", "Edge Case Tests", "Copyright Check"]

type AppState =
    | "edit"
    | "validating"
    | "validated-pass"
    | "validated-fail"
    | "auto-fixing"
    | "saving"

// ── Helper components ─────────────────────────────────────────────────────────

function LangTabs({ active, onChange }: { active: LangId; onChange: (l: LangId) => void }) {
    return (
        <div className="flex gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)]">
            {LANGS.map(l => (
                <button key={l.id} type="button" onClick={() => onChange(l.id)}
                    className={`flex-1 text-xs font-medium py-1.5 px-2 rounded-lg transition-all duration-200 ${active === l.id ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-secondary)] hover:text-[var(--color-body)]"}`}>
                    {l.label}
                </button>
            ))}
        </div>
    )
}

function StatusDot({ passed, skipped }: { passed: boolean | null; skipped?: boolean }) {
    if (skipped || passed === null) return <span className="w-5 h-5 rounded-full bg-[var(--color-neutral-border)]/50 inline-block" />
    if (passed) return <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0" />
    return <XCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
    const [open, setOpen] = useState(defaultOpen)
    return (
        <div className="border border-[var(--color-neutral-border)] rounded-2xl overflow-hidden">
            <button type="button" onClick={() => setOpen(o => !o)}
                className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-[var(--color-heading)] hover:bg-white/3 transition-colors text-left">
                {title}
                {open ? <ChevronUp className="w-4 h-4 text-[var(--color-text-secondary)]" /> : <ChevronDown className="w-4 h-4 text-[var(--color-text-secondary)]" />}
            </button>
            {open && <div className="px-5 pb-5 pt-1 space-y-3">{children}</div>}
        </div>
    )
}

// ── Auto-Fix log panel ────────────────────────────────────────────────────────

function AutoFixPanel({ attempt, fixLog, maxAttempts = 3 }: { attempt: number; fixLog: string[]; maxAttempts?: number }) {
    const bottomRef = useRef<HTMLDivElement>(null)
    useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }) }, [fixLog.length])
    return (
        <div className="glass-card border-2 border-[var(--color-primary)]/30 bg-[var(--color-primary)]/5 p-6 space-y-4">
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-[var(--color-primary)]/20 animate-pulse">
                    <Wrench className="w-5 h-5 text-[var(--color-primary)]" />
                </div>
                <div>
                    <h3 className="text-sm font-bold text-[var(--color-heading)]">
                        Auto-Fix Active — Attempt {attempt}/{maxAttempts}
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                        DeepSeek R1 is analyzing failures and applying targeted code patches
                    </p>
                </div>
            </div>
            <div className="bg-[var(--color-background)] rounded-xl border border-[var(--color-neutral-border)] p-4 h-40 overflow-y-auto font-mono text-xs space-y-1">
                {fixLog.map((line, i) => (
                    <div key={i} className={`${line.startsWith("✅") ? "text-green-400" : line.startsWith("❌") ? "text-red-400" : line.startsWith("🔧") ? "text-[var(--color-primary)]" : "text-[var(--color-text-secondary)]"}`}>
                        {line}
                    </div>
                ))}
                <div ref={bottomRef} />
            </div>
        </div>
    )
}

// ── Validation progress stepper ───────────────────────────────────────────────

function ValidationStepper({ currentStep }: { currentStep: number }) {
    return (
        <div className="glass-card p-6 space-y-3">
            <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Validation Pipeline</p>
            <div className="flex items-center gap-2">
                {VALIDATION_STEPS.map((label, i) => {
                    const done   = i < currentStep
                    const active = i === currentStep
                    return (
                        <div key={label} className="flex items-center gap-2 flex-1">
                            <div className={`flex items-center gap-2 ${done || active ? "opacity-100" : "opacity-30"} transition-opacity duration-500`}>
                                <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold transition-all duration-300 ${done ? "bg-green-500/20 text-green-400" : active ? "bg-[var(--color-primary)]/20 text-[var(--color-primary)]" : "bg-[var(--color-neutral-border)]/30 text-[var(--color-text-secondary)]"}`}>
                                    {done ? <CheckCircle2 className="w-4 h-4" /> : active ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : i + 1}
                                </div>
                                <span className={`text-xs whitespace-nowrap ${active ? "text-[var(--color-body)] font-medium" : done ? "text-green-400" : "text-[var(--color-text-secondary)]"}`}>{label}</span>
                            </div>
                            {i < VALIDATION_STEPS.length - 1 && (
                                <div className={`flex-1 h-px transition-colors duration-500 ${done ? "bg-green-500/40" : "bg-[var(--color-neutral-border)]/40"}`} />
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

// ── Validation Report panel ───────────────────────────────────────────────────

function ValidationReportPanel({ report, onUseSuggestedTitle }: {
    report: ValidationReport; onUseSuggestedTitle: (t: string) => void
}) {
    return (
        <div className={`glass-card border-2 p-6 space-y-5 ${report.can_save ? "border-green-500/30 bg-green-500/5" : "border-red-500/20 bg-red-500/5"}`}>
            <div className="flex items-center gap-3">
                {report.can_save
                    ? <CheckCircle2 className="w-6 h-6 text-green-400" />
                    : <XCircle className="w-6 h-6 text-red-400" />}
                <div>
                    <h3 className="text-sm font-bold text-[var(--color-heading)]">
                        Validation {report.can_save ? "Passed ✅" : "Failed ❌"}
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">{report.summary}</p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-5">
                {/* Syntax */}
                <div>
                    <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">Syntax / Compile</p>
                    <div className="space-y-2">
                        {LANGS.map(l => {
                            const r = report.syntax_checks?.[l.id]
                            return (
                                <div key={l.id} className="flex items-start gap-2 text-xs">
                                    <StatusDot passed={r?.passed ?? null} skipped={r?.skipped} />
                                    <div>
                                        <span className="font-medium text-[var(--color-body)]">{l.label}</span>
                                        {r?.error && <p className="text-red-400 font-mono text-[10px] mt-0.5 line-clamp-2">{r.error}</p>}
                                        {r?.skipped && <p className="text-[var(--color-text-secondary)] text-[10px]">No template</p>}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Solution correctness */}
                <div>
                    <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">Solution Correctness</p>
                    <div className="space-y-2">
                        {LANGS.map(l => {
                            const r = report.solution_checks?.[l.id]
                            if (!r || r.skipped) return (
                                <div key={l.id} className="flex items-center gap-2 text-xs">
                                    <StatusDot passed={null} skipped />
                                    <span className="font-medium text-[var(--color-body)]">{l.label}</span>
                                    <span className="text-[var(--color-text-secondary)] text-[10px]">No solution</span>
                                </div>
                            )
                            const failedTests = (r.results || []).filter(t => !t.passed)
                            return (
                                <div key={l.id} className="text-xs">
                                    <div className="flex items-center gap-2">
                                        <StatusDot passed={r.all_passed ?? false} />
                                        <span className="font-medium text-[var(--color-body)]">{l.label}</span>
                                        <span className={r.all_passed ? "text-green-400" : "text-red-400"}>
                                            {r.passed_count}/{r.total_count}
                                        </span>
                                    </div>
                                    {failedTests.length > 0 && (
                                        <div className="ml-7 mt-1 space-y-1">
                                            {failedTests.slice(0, 2).map(t => (
                                                <p key={t.test_index} className="text-[10px] text-red-400 font-mono">
                                                    Test {t.test_index + 1}: expected <span className="bg-red-500/10 px-1 rounded">"{t.expected?.trim()}"</span> got <span className="bg-red-500/10 px-1 rounded">"{t.got?.trim()}"</span>
                                                </p>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Edge cases */}
                <div>
                    <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">Edge Case Tests</p>
                    {report.edge_case_checks?.skipped ? (
                        <p className="text-xs text-[var(--color-text-secondary)]">Skipped — no solution available</p>
                    ) : (
                        <div className="space-y-1.5">
                            {Object.entries(report.edge_case_checks?.checks || {}).map(([name, result]) => (
                                <div key={name} className="flex items-center gap-2 text-xs">
                                    <StatusDot passed={!result.crashed} />
                                    <span className="text-[var(--color-body)] capitalize">{name.replace(/_/g, " ")}</span>
                                    <span className={`ml-auto text-[10px] ${result.crashed ? "text-red-400" : "text-green-400"}`}>{result.status}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Copyright */}
                <div>
                    <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">Copyright Check</p>
                    {report.copyright_check?.skipped ? (
                        <p className="text-xs text-[var(--color-text-secondary)]">Skipped</p>
                    ) : (
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                {report.copyright_check.is_risky
                                    ? <AlertTriangle className="w-5 h-5 text-yellow-400" />
                                    : <CheckCircle2 className="w-5 h-5 text-green-400" />}
                                <span className="text-xs font-medium text-[var(--color-body)]">
                                    Risk: {report.copyright_check.risk_score}/10
                                </span>
                            </div>
                            <p className="text-[10px] text-[var(--color-text-secondary)]">{report.copyright_check.analysis}</p>
                            {(report.copyright_check.suggested_titles || []).length > 0 && (
                                <div className="space-y-1.5 mt-2">
                                    <p className="text-[10px] font-medium text-[var(--color-text-secondary)]">Suggested titles:</p>
                                    {report.copyright_check.suggested_titles!.map((t, i) => (
                                        <button key={i} type="button" onClick={() => onUseSuggestedTitle(t)}
                                            className="block w-full text-left text-xs px-3 py-1.5 rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 transition-colors">
                                            ↗ {t}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

// ── Main Preview Page ─────────────────────────────────────────────────────────

function PreviewPageInner() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const token = getToken()

    const [question, setQuestion] = useState<Question | null>(null)
    const [activeLang, setActiveLang] = useState<LangId>("python")
    const [codeTab, setCodeTab] = useState<"templates" | "solutions">("templates")

    const [state, setState] = useState<AppState>("edit")
    const [validationStep, setValidationStep] = useState(-1)
    const [report, setReport] = useState<ValidationReport | null>(null)

    // Auto-fix state
    const [autoFixAttempt, setAutoFixAttempt] = useState(0)
    const [autoFixLog, setAutoFixLog] = useState<string[]>([])
    const MAX_ATTEMPTS = 3

    // Load question from sessionStorage or by ID
    useEffect(() => {
        const stored = sessionStorage.getItem("qb_question")
        const id = searchParams.get("id")
        if (stored && !id) {
            try { setQuestion(JSON.parse(stored)) } catch {}
        } else if (id) {
            fetch(`${ADMIN_BASE_URL}/questions/bank/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json()).then(d => {
                if (d.question) {
                    const q = d.question
                    setQuestion({
                        ...q,
                        language_templates:    q.code_details?.language_templates || {},
                        solution_code_per_lang: q.code_details?.solution_code_per_lang || {},
                        constraints:   q.code_details?.constraints || "",
                        input_format:  q.code_details?.input_format || "",
                        output_format: q.code_details?.output_format || "",
                        test_cases:    q.code_details?.test_cases || [],
                        cpu_time_limit: q.code_details?.cpu_time_limit || 2,
                        memory_limit:   q.code_details?.memory_limit || 262144,
                    })
                }
            }).catch(() => toast.error("Failed to load question"))
        }
    }, [searchParams, token])

    const updateQ = useCallback((updates: Partial<Question>) => {
        setQuestion(prev => prev ? { ...prev, ...updates } : prev)
        setReport(null)
    }, [])

    const updateTemplate = (lang: LangId, field: keyof LangTemplate, val: string) => {
        setQuestion(prev => prev ? {
            ...prev,
            language_templates: { ...prev.language_templates, [lang]: { ...prev.language_templates[lang], [field]: val } }
        } : prev)
        setReport(null)
    }

    const updateSolution = (lang: LangId, val: string) => {
        setQuestion(prev => prev ? {
            ...prev,
            solution_code_per_lang: { ...prev.solution_code_per_lang, [lang]: val }
        } : prev)
        setReport(null)
    }

    const updateTestCase = (i: number, field: keyof TestCase, val: string | boolean) => {
        const tcs = [...(question?.test_cases || [])]
        tcs[i] = { ...tcs[i], [field]: val }
        updateQ({ test_cases: tcs })
    }

    // ── Validate ──────────────────────────────────────────────────────────────
    const runValidation = useCallback(async (q: Question): Promise<ValidationReport | null> => {
        setState("validating")
        setReport(null)
        setValidationStep(0)

        const stepDelay = (ms: number) => new Promise(r => setTimeout(r, ms))

        try {
            await stepDelay(800)
            setValidationStep(1)
            await stepDelay(800)
            setValidationStep(2)
            await stepDelay(600)
            setValidationStep(3)

            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/validate`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                    title:                  q.title,
                    description:            q.description,
                    test_cases:             q.test_cases,
                    language_templates:     q.language_templates,
                    solution_code_per_lang: q.solution_code_per_lang,
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.message || "Validation request failed")

            setValidationStep(4) // all steps done
            setReport(data)

            if (data.can_save) {
                setState("validated-pass")
                toast.success("✅ All checks passed! Question is ready to save.")
            } else {
                setState("validated-fail")
            }

            return data
        } catch (err) {
            setState("edit")
            toast.error(err instanceof Error ? err.message : "Validation failed")
            return null
        }
    }, [token])

    // ── Auto-Fix Loop ─────────────────────────────────────────────────────────
    const runAutoFix = useCallback(async (currentQ: Question, currentReport: ValidationReport) => {
        let q = { ...currentQ }
        let r = { ...currentReport }
        let attempt = 0

        setState("auto-fixing")
        setAutoFixAttempt(0)
        setAutoFixLog([])

        while (attempt < MAX_ATTEMPTS) {
            attempt++
            setAutoFixAttempt(attempt)
            setAutoFixLog(prev => [...prev, ``, `━━━ Attempt ${attempt}/${MAX_ATTEMPTS} ━━━`])

            // Log current failures
            Object.entries(r.syntax_checks || {}).forEach(([lang, rc]) => {
                if (rc && rc.passed === false) setAutoFixLog(prev => [...prev, `❌ ${lang}: compile error — ${rc.error?.slice(0, 80)}`])
            })
            Object.entries(r.solution_checks || {}).forEach(([lang, rc]) => {
                if (rc && typeof rc === 'object' && !Array.isArray(rc) && !rc.skipped && !rc.all_passed)
                    setAutoFixLog(prev => [...prev, `❌ ${lang}: ${rc.passed_count}/${rc.total_count} tests passed`])
            })

            setAutoFixLog(prev => [...prev, `🔧 Calling DeepSeek R1 auto-fix agent...`])

            try {
                const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/auto-fix`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                    body: JSON.stringify({ question: q, validationReport: r, attemptNumber: attempt }),
                })
                const data = await res.json()
                if (!res.ok) throw new Error(data.message || "Auto-fix request failed")

                setAutoFixLog(prev => [...prev, `🔧 Fix applied: ${data.fixSummary}`])
                if (data.fixDetails?.fixed_languages?.length) {
                    setAutoFixLog(prev => [...prev, `   Languages patched: ${data.fixDetails.fixed_languages.join(", ")}`])
                }

                q = data.patchedQuestion
                setQuestion(q)
            } catch (err) {
                setAutoFixLog(prev => [...prev, `❌ Auto-fix request failed: ${err instanceof Error ? err.message : "Unknown error"}`])
                break
            }

            // Re-validate
            setAutoFixLog(prev => [...prev, `🔄 Re-validating...`])
            const newReport = await runValidation(q)
            if (!newReport) break

            r = newReport

            if (newReport.can_save) {
                setAutoFixLog(prev => [...prev, `✅ All checks passed after ${attempt} attempt(s)!`])
                toast.success(`🎉 Auto-fixed in ${attempt} attempt${attempt > 1 ? "s" : ""}! Ready to save.`)
                return
            } else {
                setAutoFixLog(prev => [...prev, `❌ Still failing after attempt ${attempt}.`])
            }
        }

        // Exhausted
        setAutoFixLog(prev => [...prev, ``, `━━━ 3 attempts exhausted ━━━`, `⚠️ Auto-fix could not resolve all issues.`, `   Review the errors below and edit manually, then try again.`])
        setState("validated-fail")
        toast.error("Auto-fix exhausted 3 attempts — please review and fix manually.")
    }, [token, runValidation])

    const handleValidateAndSave = async () => {
        if (!question) return
        const r = await runValidation(question)
        if (!r) return
        if (!r.can_save) {
            // Auto-trigger fix loop
            await runAutoFix(question, r)
        }
    }

    // ── Save to DB ────────────────────────────────────────────────────────────
    const handleSave = async () => {
        if (!report?.can_save || !question) return
        setState("saving")
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                    type: "coding",
                    title: question.title,
                    description: question.description,
                    difficulty: question.difficulty,
                    tags: question.tags,
                    topic: question.topic,
                    marks: question.default_marks,
                    cpu_time_limit: question.cpu_time_limit,
                    memory_limit: question.memory_limit,
                    constraints: question.constraints,
                    input_format: question.input_format,
                    output_format: question.output_format,
                    editorial: question.editorial,
                    test_cases: question.test_cases,
                    language_templates: question.language_templates,
                    solution_code_per_lang: question.solution_code_per_lang,
                    validation_status: "validated",
                    source_lc_id: question.source_lc_id ?? null,  // ← pass LC reference through
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.message || "Save failed")
            sessionStorage.removeItem("qb_question")
            toast.success("✅ Question saved to global bank!")
            router.push("/question-builder")
        } catch (err) {
            setState("validated-pass")
            toast.error(err instanceof Error ? err.message : "Save failed")
        }
    }

    if (!question) {
        return (
            <div className="flex items-center justify-center h-64 gap-3">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--color-primary)]" />
                <span className="text-sm text-[var(--color-text-secondary)]">Loading question...</span>
            </div>
        )
    }

    const monacoLang = LANGS.find(l => l.id === activeLang)?.monaco || "python"
    const isWorking = state === "validating" || state === "auto-fixing" || state === "saving"

    return (
        <div className="space-y-5 pb-24">
            {/* Header */}
            <div className="flex items-center gap-3">
                <button onClick={() => router.push("/question-builder")}
                    className="p-2 rounded-xl hover:bg-[var(--color-neutral-border)]/30 text-[var(--color-text-secondary)] transition-colors">
                    <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="flex-1">
                    <h1 className="text-xl font-bold text-[var(--color-heading)]">Preview & Validate</h1>
                    <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">Review generated content, edit if needed, then validate and save</p>
                </div>
            </div>

            {/* Two-column layout */}
            <div className="grid grid-cols-[60%_40%] gap-5">
                {/* LEFT: Problem details */}
                <div className="space-y-4">
                    <Section title="Problem Statement">
                        <div>
                            <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Title</label>
                            <input value={question.title} onChange={e => updateQ({ title: e.target.value })}
                                className="w-full px-3 py-2.5 text-lg font-bold bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-heading)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40" />
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <div>
                                <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Difficulty</label>
                                <select value={question.difficulty} onChange={e => updateQ({ difficulty: e.target.value })}
                                    className="w-full px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40">
                                    {["easy","medium","hard"].map(d => <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Time (s)</label>
                                <input type="number" step="0.5" min="0.5" value={question.cpu_time_limit}
                                    onChange={e => updateQ({ cpu_time_limit: Number(e.target.value) })}
                                    className="w-full px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40" />
                            </div>
                            <div>
                                <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Memory (KB)</label>
                                <input type="number" step="65536" min="65536" value={question.memory_limit}
                                    onChange={e => updateQ({ memory_limit: Number(e.target.value) })}
                                    className="w-full px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40" />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Description</label>
                            <textarea value={question.description} onChange={e => updateQ({ description: e.target.value })} rows={6}
                                className="w-full px-3 py-2.5 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 resize-none" />
                        </div>
                    </Section>

                    <Section title="Problem Details" defaultOpen={false}>
                        <div>
                            <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Constraints</label>
                            <textarea value={question.constraints || ""} onChange={e => updateQ({ constraints: e.target.value })} rows={3}
                                className="w-full px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 resize-none font-mono" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            {(["input_format","output_format"] as const).map(field => (
                                <div key={field}>
                                    <label className="block text-xs text-[var(--color-text-secondary)] mb-1">{field === "input_format" ? "Input Format" : "Output Format"}</label>
                                    <textarea value={question[field] || ""} onChange={e => updateQ({ [field]: e.target.value })} rows={3}
                                        className="w-full px-3 py-2 text-sm bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl text-[var(--color-body)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 resize-none" />
                                </div>
                            ))}
                        </div>
                    </Section>

                    <Section title={`Test Cases (${question.test_cases?.length || 0})`}>
                        <div className="space-y-3">
                            {(question.test_cases || []).map((tc, i) => (
                                <div key={i} className={`p-3 rounded-xl border space-y-2 ${tc.is_hidden ? "bg-[var(--color-background)]/30 border-[var(--color-neutral-border)]/50" : "bg-[var(--color-background)] border-[var(--color-neutral-border)]"}`}>
                                    <div className="flex items-center gap-3">
                                        <span className="text-[10px] font-bold text-[var(--color-text-secondary)]">TEST {i+1}</span>
                                        {tc.is_hidden && <span className="text-[9px] px-2 py-0.5 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] font-semibold">HIDDEN</span>}
                                        <label className="ml-auto flex items-center gap-2 text-xs cursor-pointer">
                                            <input type="checkbox" checked={tc.is_hidden} onChange={e => updateTestCase(i, "is_hidden", e.target.checked)} className="accent-[var(--color-primary)]" />
                                            Hide
                                        </label>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <p className="text-[10px] text-[var(--color-text-secondary)] mb-1">stdin</p>
                                            <textarea value={tc.input} onChange={e => updateTestCase(i, "input", e.target.value)} rows={2}
                                                className="w-full px-2 py-1.5 text-xs font-mono bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-lg text-[var(--color-body)] focus:outline-none resize-none" />
                                        </div>
                                        <div>
                                            <p className="text-[10px] text-[var(--color-text-secondary)] mb-1">expected stdout</p>
                                            <textarea value={tc.expected_output} onChange={e => updateTestCase(i, "expected_output", e.target.value)} rows={2}
                                                className="w-full px-2 py-1.5 text-xs font-mono bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-lg text-[var(--color-body)] focus:outline-none resize-none" />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button type="button" onClick={() => updateQ({ test_cases: [...(question.test_cases || []), { input: "", expected_output: "", is_hidden: true }] })}
                            className="text-xs text-[var(--color-primary)] hover:underline">
                            + Add test case
                        </button>
                    </Section>
                </div>

                {/* RIGHT: Code editors */}
                <div className="space-y-4">
                    <div className="glass-card p-4 space-y-4 sticky top-4">
                        {/* Templates / Solutions tab */}
                        <div className="flex gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-neutral-border)]">
                            {(["templates","solutions"] as const).map(tab => (
                                <button key={tab} type="button" onClick={() => setCodeTab(tab)}
                                    className={`flex-1 text-[10px] font-semibold py-1.5 rounded-lg transition-all ${codeTab===tab ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-secondary)] hover:text-[var(--color-body)]"}`}>
                                    {tab === "templates" ? "Templates (Student)" : "Solutions (Hidden)"}
                                </button>
                            ))}
                        </div>

                        <LangTabs active={activeLang} onChange={setActiveLang} />

                        {codeTab === "templates" ? (
                            <div className="space-y-2">
                                {(["header","body","footer"] as const).map(part => {
                                    const isLocked = part !== "body"
                                    return (
                                        <div key={part}>
                                            <div className={`flex items-center gap-1.5 px-2 py-1 rounded-t text-[10px] font-semibold border border-b-0 ${isLocked ? "bg-[var(--color-background)]/60 text-[var(--color-text-secondary)] border-[var(--color-neutral-border)]" : "bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20"}`}>
                                                {isLocked && <Shield className="w-3 h-3" />}
                                                {part.charAt(0).toUpperCase() + part.slice(1)}
                                                {isLocked && <span className="ml-auto opacity-50">student locked</span>}
                                            </div>
                                            <div className={`border rounded-b overflow-hidden ${isLocked ? "border-[var(--color-neutral-border)] opacity-70" : "border-[var(--color-primary)]/20"}`}>
                                                <MonacoEditor
                                                    height={part === "body" ? 120 : 80}
                                                    language={monacoLang}
                                                    value={question.language_templates?.[activeLang]?.[part] || ""}
                                                    onChange={v => { if (!isLocked) updateTemplate(activeLang, part, v || "") }}
                                                    options={{ fontSize: 11, minimap: { enabled: false }, scrollBeyondLastLine: false, lineNumbers: "off", readOnly: false, theme: "vs-dark", automaticLayout: true, padding: { top: 6, bottom: 6 } }}
                                                    theme="vs-dark"
                                                />
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        ) : (
                            <div>
                                <p className="text-[10px] text-[var(--color-text-secondary)] mb-2">Complete standalone solution — used for validation, never shown to students</p>
                                <div className="border border-[var(--color-primary)]/20 rounded-xl overflow-hidden">
                                    <MonacoEditor
                                        height={320}
                                        language={monacoLang}
                                        value={question.solution_code_per_lang?.[activeLang] || ""}
                                        onChange={v => updateSolution(activeLang, v || "")}
                                        options={{ fontSize: 12, minimap: { enabled: false }, scrollBeyondLastLine: false, lineNumbers: "on", theme: "vs-dark", automaticLayout: true, padding: { top: 8, bottom: 8 } }}
                                        theme="vs-dark"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Validation stepper — shown when validating */}
            {state === "validating" && <ValidationStepper currentStep={validationStep} />}

            {/* Auto-fix panel */}
            {state === "auto-fixing" && <AutoFixPanel attempt={autoFixAttempt} fixLog={autoFixLog} />}

            {/* Validation report */}
            {report && state !== "auto-fixing" && state !== "validating" && (
                <ValidationReportPanel report={report} onUseSuggestedTitle={t => updateQ({ title: t })} />
            )}

            {/* Failed report + manual edit prompt (after 3 exhausted retries) */}
            {state === "validated-fail" && report && autoFixAttempt >= MAX_ATTEMPTS && (
                <div className="glass-card p-5 border border-yellow-500/20 bg-yellow-500/5">
                    <div className="flex items-center gap-3 mb-3">
                        <AlertTriangle className="w-5 h-5 text-yellow-400" />
                        <p className="text-sm font-semibold text-[var(--color-heading)]">Auto-fix exhausted {MAX_ATTEMPTS} attempts</p>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)] mb-4">
                        Review the errors above, edit the failing solutions or templates manually, then click "Validate &amp; Save" again to restart the pipeline.
                    </p>
                    <Button variant="neutral" onClick={() => { setAutoFixAttempt(0); setAutoFixLog([]); setState("edit") }}>
                        <RotateCcw className="w-4 h-4 mr-2" /> Reset &amp; Edit Manually
                    </Button>
                </div>
            )}

            {/* Sticky action bar */}
            <div className="fixed bottom-0 left-60 right-0 z-30">
                <div className="mx-auto max-w-[calc(100%-2rem)] m-4">
                    <div className="glass-card px-6 py-4 flex items-center justify-between border border-[var(--color-glass-border)] shadow-2xl">
                        <div className="text-xs text-[var(--color-text-secondary)]">
                            {question.test_cases?.length || 0} test cases ·{" "}
                            {(question.test_cases?.length || 0) >= 10
                                ? <span className="text-green-400">Ready to validate</span>
                                : <span className="text-yellow-400">{10 - (question.test_cases?.length || 0)} more recommended</span>}
                        </div>
                        <div className="flex gap-3">
                            {state !== "validated-pass" && (
                                <Button type="button" variant="neutral" onClick={handleValidateAndSave} disabled={isWorking}>
                                    {state === "validating"  ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Validating...</> :
                                     state === "auto-fixing" ? <><Wrench className="w-4 h-4 animate-bounce mr-2" /> Auto-Fixing...</> :
                                     <><Play className="w-4 h-4 mr-2" /> Validate &amp; Save</>}
                                </Button>
                            )}
                            {state === "validated-pass" && (
                                <Button type="button" onClick={handleSave}>
                                    <Save className="w-4 h-4 mr-2" /> Save to Global Bank
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default function PreviewPage() {
    return (
        <Suspense fallback={<div className="flex items-center justify-center h-64"><Loader2 className="w-5 h-5 animate-spin text-[var(--color-primary)]" /></div>}>
            <PreviewPageInner />
        </Suspense>
    )
}
