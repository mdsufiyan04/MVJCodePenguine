-- =============================================
-- CodePenguin — Add shuffle columns to assessment_invitees
-- Run against: each org's dedicated Neon project DB
-- =============================================
-- These columns were defined in 002_org_db_template.sql but were missing
-- from org databases created before this migration was run.

DO $$
BEGIN
  -- Add question_order column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'assessment_invitees' AND column_name = 'question_order'
  ) THEN
    ALTER TABLE assessment_invitees ADD COLUMN question_order JSONB;
    RAISE NOTICE 'Added column: assessment_invitees.question_order';
  ELSE
    RAISE NOTICE 'Column already exists: assessment_invitees.question_order';
  END IF;

  -- Add option_seed column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'assessment_invitees' AND column_name = 'option_seed'
  ) THEN
    ALTER TABLE assessment_invitees ADD COLUMN option_seed INT;
    RAISE NOTICE 'Added column: assessment_invitees.option_seed';
  ELSE
    RAISE NOTICE 'Column already exists: assessment_invitees.option_seed';
  END IF;

  -- Add submitted_at column if it doesn't exist (added in migration 006)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'assessment_invitees' AND column_name = 'submitted_at'
  ) THEN
    ALTER TABLE assessment_invitees ADD COLUMN submitted_at TIMESTAMP;
    RAISE NOTICE 'Added column: assessment_invitees.submitted_at';
  ELSE
    RAISE NOTICE 'Column already exists: assessment_invitees.submitted_at';
  END IF;
END $$;
