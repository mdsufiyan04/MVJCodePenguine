"use client"
import * as React from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

interface ModalProps {
    isOpen: boolean
    onClose: () => void
    title?: string
    children: React.ReactNode
    className?: string
}

export function Modal({ isOpen, onClose, title, children, className }: ModalProps) {
    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className={cn("glass-modal w-full max-w-lg p-6 relative animate-in fade-in zoom-in-95 duration-200", className)}>
                <button onClick={onClose} className="absolute right-4 top-4 hover:text-white text-[var(--color-text-secondary)]">
                    <X className="w-5 h-5" />
                </button>
                {title && <h2 className="text-lg font-semibold mb-4 text-[var(--color-heading)]">{title}</h2>}
                <div>{children}</div>
            </div>
        </div>
    )
}
