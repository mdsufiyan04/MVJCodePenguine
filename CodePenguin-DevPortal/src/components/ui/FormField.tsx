"use client"
import * as React from "react"
import { cn } from "@/lib/utils"
import { X } from "lucide-react"

// ─── Form Field Wrapper ───────────────────────────────────────

interface FormFieldProps {
    label: string
    required?: boolean
    description?: string
    children: React.ReactNode
    className?: string
}

export function FormField({ label, required, description, children, className }: FormFieldProps) {
    return (
        <div className={cn("space-y-1.5", className)}>
            <label className="block text-sm font-medium text-[var(--color-body)]">
                {label}
                {required && <span className="text-red-400 ml-1">*</span>}
            </label>
            {description && (
                <p className="text-xs text-[var(--color-text-secondary)]">{description}</p>
            )}
            {children}
        </div>
    )
}

// ─── Text Input ───────────────────────────────────────────────

const inputBase =
    "w-full bg-[var(--color-background)] border border-[var(--color-neutral-border)] rounded-lg px-3 py-2.5 text-sm text-[var(--color-body)] placeholder:text-[var(--color-text-secondary)]/50 focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent focus:outline-none transition-all duration-200"

export const TextInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
    ({ className, ...props }, ref) => (
        <input ref={ref} className={cn(inputBase, className)} {...props} />
    )
)
TextInput.displayName = "TextInput"

// ─── TextArea ─────────────────────────────────────────────────

export const TextArea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
    ({ className, ...props }, ref) => (
        <textarea
            ref={ref}
            className={cn(inputBase, "min-h-[80px] resize-y", className)}
            {...props}
        />
    )
)
TextArea.displayName = "TextArea"

// ─── Select ───────────────────────────────────────────────────

interface SelectInputProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
    options: { value: string; label: string }[]
    placeholder?: string
}

export const SelectInput = React.forwardRef<HTMLSelectElement, SelectInputProps>(
    ({ className, options, placeholder, ...props }, ref) => (
        <select ref={ref} className={cn(inputBase, "cursor-pointer", className)} {...props}>
            {placeholder && (
                <option value="" disabled>
                    {placeholder}
                </option>
            )}
            {options.map((opt, i) => (
                <option key={opt.value || `__opt_${i}`} value={opt.value}>
                    {opt.label}
                </option>
            ))}
        </select>
    )
)
SelectInput.displayName = "SelectInput"

// ─── Toggle Switch ────────────────────────────────────────────

interface ToggleProps {
    checked: boolean
    onChange: (checked: boolean) => void
    label?: string
    description?: string
    disabled?: boolean
}

export function Toggle({ checked, onChange, label, description, disabled }: ToggleProps) {
    return (
        <label className={cn("flex items-center gap-3 cursor-pointer group", disabled && "opacity-50 pointer-events-none")}>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => onChange(!checked)}
                disabled={disabled}
                className={cn(
                    "relative inline-flex h-6 w-11 flex-shrink-0 rounded-full transition-colors duration-200",
                    checked
                        ? "bg-[var(--color-primary)]"
                        : "bg-[var(--color-neutral-border)]"
                )}
            >
                <span
                    className={cn(
                        "inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-200 mt-1",
                        checked ? "translate-x-6 ml-0" : "translate-x-1"
                    )}
                />
            </button>
            {(label || description) && (
                <div>
                    {label && <span className="text-sm text-[var(--color-body)]">{label}</span>}
                    {description && <p className="text-xs text-[var(--color-text-secondary)]">{description}</p>}
                </div>
            )}
        </label>
    )
}

// ─── Tags Input ───────────────────────────────────────────────

interface TagsInputProps {
    tags: string[]
    onChange: (tags: string[]) => void
    placeholder?: string
}

export function TagsInput({ tags, onChange, placeholder = "Add tag and press Enter" }: TagsInputProps) {
    const [inputValue, setInputValue] = React.useState("")

    const addTag = () => {
        const tag = inputValue.trim().toLowerCase()
        if (tag && !tags.includes(tag)) {
            onChange([...tags, tag])
        }
        setInputValue("")
    }

    const removeTag = (index: number) => {
        onChange(tags.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault()
                            addTag()
                        }
                    }}
                    className={cn(inputBase, "flex-1")}
                    placeholder={placeholder}
                />
            </div>
            {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag, i) => (
                        <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/20"
                        >
                            {tag}
                            <button
                                type="button"
                                onClick={() => removeTag(i)}
                                className="hover:text-white transition-colors"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    )
}
