// ─── Question Types ───────────────────────────────────────────

export type OrgQuestionType =
    | "mcq"
    | "coding"
    | "short_descriptive"
    | "long_descriptive"
    | "output_based"
    | "debugging"
    | "sql_query"

export type Difficulty = "easy" | "medium" | "hard"

export type NegMarkingType = "none" | "fixed" | "percentage"

export type EvalType = "auto" | "manual" | "hybrid"

export interface McqOption {
    id?: string
    text: string
    isCorrect: boolean
}

export interface TestCase {
    input: string
    expected_output: string
    is_hidden: boolean
}

export interface OrgQuestion {
    id?: string
    title: string
    description?: string
    type: OrgQuestionType
    difficulty: Difficulty
    subjectId?: string
    topic?: string
    tags?: string[]
    defaultMarks: number
    negativeMarks?: number
    negativeMarkingType?: NegMarkingType
    isReusable?: boolean

    // MCQ fields
    options?: McqOption[]
    allowMultipleCorrect?: boolean
    explanation?: string

    // Coding / Debugging / Output-Based / SQL fields
    starterCode?: string
    language?: string
    solutionCode?: string
    testCases?: TestCase[]
    hints?: string[]
    expectedOutput?: string

    // Descriptive fields
    expectedAnswer?: string
    wordLimit?: number
    evalType?: EvalType
    rubric?: string

    // Metadata
    is_active?: boolean
    created_at?: string
    updated_at?: string
}

// ─── Subject ──────────────────────────────────────────────────

export interface Subject {
    id: string
    name: string
    displayName: string
    description?: string
    is_active?: boolean
}

// ─── Assessment Types ─────────────────────────────────────────

export type AssessmentStatus = "draft" | "scheduled" | "active" | "closed" | "archived"

export type SelectionMode = "RANDOM" | "CUSTOM" | "INLINE"

export interface AssessmentSection {
    tempId?: string
    title: string
    description?: string
    displayOrder: number
    sectionTimeLimit?: number
}

export interface AssessmentQuestionGroup {
    mode: SelectionMode
    sectionIndex: number
    marks?: number

    // RANDOM fields
    count?: number
    filters?: {
        type?: OrgQuestionType
        difficulty?: Difficulty
        subjectId?: string
    }
    // Multi-difficulty RANDOM rows (new)
    randomRows?: { difficulty: Difficulty; count: number }[]

    // CUSTOM fields
    questionIds?: string[]
}

export interface Invitee {
    userId?: string
    email: string
    fullName: string
}

export interface Assessment {
    id?: string
    title: string
    description?: string
    subjectId?: string
    startDate?: string
    endDate?: string
    durationMinutes?: number
    allowBackAndForth: boolean
    shuffleQuestions: boolean
    shuffleOptions: boolean
    isOpenToAll: boolean
    enableScreenRecording: boolean
    enableVideoRecording: boolean
    enableAudioRecording: boolean
    negativeMarkingEnabled: boolean
    defaultNegativeMarkingType: NegMarkingType
    defaultNegativeValue: number
    status: AssessmentStatus

    sections: AssessmentSection[]
    questions: AssessmentQuestionGroup[]
    invitees: Invitee[]
}

// ─── Label maps ───────────────────────────────────────────────

export const QUESTION_TYPE_LABELS: Record<OrgQuestionType, string> = {
    mcq: "Multiple Choice",
    coding: "Coding",
    short_descriptive: "Short Answer",
    long_descriptive: "Long Answer",
    output_based: "Output Based",
    debugging: "Debugging",
    sql_query: "SQL Query",
}

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
}

export const DIFFICULTY_COLORS: Record<Difficulty, string> = {
    easy: "bg-green-500/10 text-green-400",
    medium: "bg-yellow-500/10 text-yellow-400",
    hard: "bg-red-500/10 text-red-400",
}

export const STATUS_COLORS: Record<AssessmentStatus, string> = {
    draft: "bg-gray-500/10 text-gray-400",
    scheduled: "bg-blue-500/10 text-blue-400",
    active: "bg-green-500/10 text-green-400",
    closed: "bg-purple-500/10 text-purple-400",
    archived: "bg-red-500/10 text-red-400",
}
