"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/Button"
import { ADMIN_BASE_URL } from "@/lib/config"
import { getToken } from "@/lib/auth"
import {
    ArrowLeft, CheckCircle2, XCircle, Wrench, ChevronDown,
    ChevronUp, Loader2, ScrollText, Clock, RefreshCw
} from "lucide-react"

interface FixDetail { attempt: number; fix_summary: string; fixed_languages: string[]; test_cases_patched: boolean; timestamp: string }
interface LogEntry {
    id: string; question_id: string; question_title: string
    overall_status: string; can_save: boolean
    auto_fix_applied: boolean; retry_count: number
    fix_details: FixDetail[]; error_summary: string
    syntax_checks: Record<string, { passed: boolean | null; error?: string }>
    solution_checks: Record<string, { passed_count?: number; total_count?: number; all_passed?: boolean }>
    copyright_check: { risk_score?: number; is_risky?: boolean }
    user_name: string; user_email: string
    created_at: string
}

const LANGS = ["python","cpp","java","c","javascript"]

function formatDate(iso: string) {
    return new Date(iso).toLocaleString("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    })
}

function StatusBadge({ status, canSave }: { status: string; canSave: boolean }) {
    const label = canSave ? "Passed" : status === "needs_fix" ? "Failed" : status
    const cls   = canSave
        ? "bg-green-500/10 text-green-400 border border-green-500/20"
        : "bg-red-500/10 text-red-400 border border-red-500/20"
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${cls}`}>
            {canSave ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />} {label}
        </span>
    )
}

function LogRow({ log }: { log: LogEntry }) {
    const [expanded, setExpanded] = useState(false)

    return (
        <>
            <tr
                className="hover:bg-[var(--color-primary)]/3 cursor-pointer transition-colors border-b border-[var(--color-glass-border)]"
                onClick={() => setExpanded(e => !e)}
            >
                <td className="px-5 py-4">
                    <p className="text-sm font-medium text-[var(--color-body)] truncate max-w-[240px]">{log.question_title || "—"}</p>
                    <p className="text-[10px] text-[var(--color-text-secondary)] mt-0.5 font-mono">{log.question_id?.slice(0,8)}…</p>
                </td>
                <td className="px-4 py-4 text-xs text-[var(--color-text-secondary)]">{formatDate(log.created_at)}</td>
                <td className="px-4 py-4"><StatusBadge status={log.overall_status} canSave={log.can_save} /></td>
                <td className="px-4 py-4">
                    {log.auto_fix_applied ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/20">
                            <Wrench className="w-3 h-3" /> {log.retry_count} attempt{log.retry_count !== 1 ? "s" : ""}
                        </span>
                    ) : (
                        <span className="text-xs text-[var(--color-text-secondary)]">—</span>
                    )}
                </td>
                <td className="px-4 py-4 text-xs text-[var(--color-text-secondary)]">{log.user_name || log.user_email || "—"}</td>
                <td className="px-4 py-4 text-right">
                    {expanded ? <ChevronUp className="w-4 h-4 text-[var(--color-text-secondary)] ml-auto" /> : <ChevronDown className="w-4 h-4 text-[var(--color-text-secondary)] ml-auto" />}
                </td>
            </tr>
            {expanded && (
                <tr className="bg-[var(--color-background)]/40 border-b border-[var(--color-glass-border)]">
                    <td colSpan={6} className="px-5 py-5">
                        <div className="grid grid-cols-3 gap-6 text-xs">
                            {/* Syntax */}
                            <div>
                                <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">Syntax Checks</p>
                                <div className="space-y-1.5">
                                    {LANGS.map(lang => {
                                        const r = log.syntax_checks?.[lang]
                                        if (!r) return <p key={lang} className="text-[var(--color-text-secondary)]">{lang}: no data</p>
                                        return (
                                            <div key={lang} className="flex items-start gap-2">
                                                {r.passed === null ? <span className="w-4 h-4 rounded-full bg-[var(--color-neutral-border)]/40 inline-block mt-0.5 flex-shrink-0" /> : r.passed ? <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />}
                                                <div>
                                                    <span className="font-medium text-[var(--color-body)]">{lang}</span>
                                                    {r.error && <p className="text-red-400 font-mono text-[10px] mt-0.5 line-clamp-2">{r.error}</p>}
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>

                            {/* Solution */}
                            <div>
                                <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">Solution Checks</p>
                                <div className="space-y-1.5">
                                    {LANGS.map(lang => {
                                        const r = log.solution_checks?.[lang]
                                        if (!r) return null
                                        return (
                                            <div key={lang} className="flex items-center gap-2">
                                                {r.all_passed ? <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" /> : <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />}
                                                <span className="font-medium text-[var(--color-body)]">{lang}</span>
                                                <span className={`ml-auto ${r.all_passed ? "text-green-400" : "text-red-400"}`}>{r.passed_count}/{r.total_count}</span>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>

                            {/* Auto-fix details */}
                            <div>
                                <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">Auto-Fix Details</p>
                                {log.auto_fix_applied && Array.isArray(log.fix_details) && log.fix_details.length ? (
                                    <div className="space-y-3">
                                        {log.fix_details.map((fd, i) => (
                                            <div key={i} className="bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-xl p-3">
                                                <p className="text-[var(--color-primary)] font-semibold">Attempt {fd.attempt}</p>
                                                <p className="text-[var(--color-text-secondary)] mt-1">{fd.fix_summary}</p>
                                                {fd.fixed_languages?.length > 0 && (
                                                    <p className="text-[10px] mt-1 text-[var(--color-text-secondary)]">Fixed: {fd.fixed_languages.join(", ")}</p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-[var(--color-text-secondary)]">No auto-fix applied for this run</p>
                                )}
                                {log.error_summary && (
                                    <div className="mt-3">
                                        <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">Summary</p>
                                        <p className="text-[var(--color-text-secondary)]">{log.error_summary}</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </td>
                </tr>
            )}
        </>
    )
}

export default function ValidationLogsPage() {
    const router = useRouter()
    const token = getToken()

    const [logs, setLogs] = useState<LogEntry[]>([])
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [total, setTotal] = useState(0)

    const fetchLogs = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch(`${ADMIN_BASE_URL}/questions/bank/validation-logs?page=${page}&limit=20`, {
                headers: { Authorization: `Bearer ${token}` }
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.message)
            setLogs(data.logs || [])
            setTotalPages(data.pagination?.totalPages || 1)
            setTotal(data.pagination?.total || 0)
        } catch {
            toast.error("Failed to load validation logs")
        } finally {
            setLoading(false)
        }
    }, [token, page])

    useEffect(() => { fetchLogs() }, [fetchLogs])

    const autoFixCount = logs.filter(l => l.auto_fix_applied).length
    const passCount    = logs.filter(l => l.can_save).length

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-3">
                <button onClick={() => router.push("/question-builder")}
                    className="p-2 rounded-xl hover:bg-[var(--color-neutral-border)]/30 text-[var(--color-text-secondary)] transition-colors">
                    <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="flex-1">
                    <h1 className="text-2xl font-bold text-[var(--color-heading)]">Validation Logs</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                        Full history of validation runs and auto-fix attempts
                    </p>
                </div>
                <Button variant="neutral" onClick={fetchLogs}>
                    <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
                </Button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-4 gap-4">
                {[
                    { label: "Total Runs",    value: total,        color: "text-[var(--color-text-secondary)]" },
                    { label: "Passed",        value: passCount,    color: "text-green-400" },
                    { label: "Failed",        value: logs.length - passCount, color: "text-red-400" },
                    { label: "Auto-Fixed",    value: autoFixCount, color: "text-[var(--color-primary)]" },
                ].map(s => (
                    <div key={s.label} className="glass-card p-4">
                        <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                        <p className="text-xs text-[var(--color-text-secondary)]">{s.label}</p>
                    </div>
                ))}
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-20 gap-3">
                        <Loader2 className="w-5 h-5 animate-spin text-[var(--color-primary)]" />
                        <span className="text-sm text-[var(--color-text-secondary)]">Loading logs...</span>
                    </div>
                ) : logs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <ScrollText className="w-10 h-10 text-[var(--color-text-secondary)]" />
                        <p className="text-sm text-[var(--color-text-secondary)]">No validation logs yet — run validations in the Question Builder</p>
                    </div>
                ) : (
                    <>
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[var(--color-glass-border)]">
                                    {["Question", "Timestamp", "Status", "Auto-Fix", "Author", ""].map(h => (
                                        <th key={h} className="px-4 py-3.5 text-left text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider first:px-5">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {logs.map(log => <LogRow key={log.id} log={log} />)}
                            </tbody>
                        </table>

                        {totalPages > 1 && (
                            <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--color-glass-border)]">
                                <p className="text-xs text-[var(--color-text-secondary)]">Page {page} of {totalPages} · {total} total</p>
                                <div className="flex gap-2">
                                    <Button variant="neutral" onClick={() => setPage(p => Math.max(1,p-1))} disabled={page===1}>Previous</Button>
                                    <Button variant="neutral" onClick={() => setPage(p => Math.min(totalPages,p+1))} disabled={page===totalPages}>Next</Button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
