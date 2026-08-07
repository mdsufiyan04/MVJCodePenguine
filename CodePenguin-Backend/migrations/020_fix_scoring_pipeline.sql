-- ================================================================
-- Migration 020: Fix assessment scoring pipeline (schema only)
-- Data fixes (answer re-encoding, re-grading, backfill) are handled
-- by the Node.js runner script which uses JSON.parse for safety.
-- ================================================================

-- ── 1. Fix assessment_results schema ──────────────────────────────
ALTER TABLE assessment_results
    ALTER COLUMN total_score TYPE DECIMAL(7,2) USING total_score::decimal,
    ALTER COLUMN max_score   TYPE DECIMAL(7,2) USING max_score::decimal;

ALTER TABLE assessment_results
    ADD COLUMN IF NOT EXISTS started_at         TIMESTAMP,
    ADD COLUMN IF NOT EXISTS time_taken_seconds INT,
    ADD COLUMN IF NOT EXISTS completed_at       TIMESTAMP;

-- ── 2. Ensure submissions.question_type exists ─────────────────────
ALTER TABLE submissions
    ADD COLUMN IF NOT EXISTS question_type TEXT;

-- Backfill question_type from the questions table where missing
UPDATE submissions s
SET question_type = q.type
FROM assessment_questions aq
JOIN questions q ON q.id = aq.question_id
WHERE s.question_id = aq.question_id
  AND s.assessment_id = aq.assessment_id
  AND s.question_type IS NULL;
