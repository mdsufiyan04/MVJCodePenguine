-- ============================================================
-- Migration 032: Validation Logs
-- Stores full per-attempt validation + auto-fix history
-- for the Question Builder pipeline
-- ============================================================

CREATE TABLE IF NOT EXISTS validation_logs (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id     UUID        REFERENCES questions(id) ON DELETE CASCADE,
    user_id         UUID        REFERENCES users(id) ON DELETE SET NULL,
    overall_status  TEXT        NOT NULL DEFAULT 'pending',
    can_save        BOOLEAN     NOT NULL DEFAULT false,
    -- Full validation report per check type
    syntax_checks         JSONB DEFAULT '{}',
    solution_checks       JSONB DEFAULT '{}',
    edge_case_checks      JSONB DEFAULT '{}',
    copyright_check       JSONB DEFAULT '{}',
    -- Auto-fix tracking
    auto_fix_applied      BOOLEAN NOT NULL DEFAULT false,
    retry_count           INT     NOT NULL DEFAULT 0,
    fix_details           JSONB   DEFAULT '[]',  -- array of per-attempt fix summaries
    -- Snapshot of the question as it was when this validation ran
    question_snapshot     JSONB   DEFAULT '{}',
    error_summary         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_validation_logs_user_id     ON validation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_validation_logs_question_id ON validation_logs(question_id);
CREATE INDEX IF NOT EXISTS idx_validation_logs_created_at  ON validation_logs(created_at DESC);
