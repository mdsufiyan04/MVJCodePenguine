-- 034a_email_first_invitees.sql
-- Email-first invitee refactor — Part A (non-breaking, run first)
--
-- BEFORE running 034b (NOT NULL constraint), run:
--   node scripts/backfill_invitee_emails.js
--
-- Changes:
--   1. Drop the two old partial unique indexes
--   2. Add source + source_id columns for traceability
--   3. New single unique index: (assessment_id, LOWER(email))

DO $$
BEGIN

    -- 1a. Drop old partial unique index on user_id (if exists)
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_invitees_assessment_user') THEN
        DROP INDEX idx_invitees_assessment_user;
    END IF;

    -- 1b. Drop old partial unique index on email (if exists)
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_invitees_assessment_email') THEN
        DROP INDEX idx_invitees_assessment_email;
    END IF;

    -- 2. Add source column (individual | class | elective)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'assessment_invitees' AND column_name = 'source'
    ) THEN
        ALTER TABLE assessment_invitees
        ADD COLUMN source TEXT NOT NULL DEFAULT 'individual';
    END IF;

    -- 3. Add source_id column (class_id or elective_id that spawned this invite)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'assessment_invitees' AND column_name = 'source_id'
    ) THEN
        ALTER TABLE assessment_invitees
        ADD COLUMN source_id UUID DEFAULT NULL;
    END IF;

END $$;

-- 4. New case-insensitive unique index on (assessment_id, email)
--    This replaces both partial indexes with one clean constraint.
CREATE UNIQUE INDEX IF NOT EXISTS idx_invitees_assessment_email
    ON assessment_invitees(assessment_id, LOWER(email))
    WHERE email IS NOT NULL;

-- Keep existing performance indexes
CREATE INDEX IF NOT EXISTS idx_invitees_source    ON assessment_invitees(source);
CREATE INDEX IF NOT EXISTS idx_invitees_source_id ON assessment_invitees(source_id) WHERE source_id IS NOT NULL;
