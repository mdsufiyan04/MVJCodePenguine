-- =============================================
-- CodePenguin — Global Coding Question Import Tracking
-- Run against: each org's dedicated Neon DB
-- =============================================

-- When an org imports a coding question from the Global DB,
-- a read-only copy is inserted into the org's local questions table.
-- These columns track the provenance of that copy.

ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS is_imported_global  BOOLEAN  DEFAULT false,
  ADD COLUMN IF NOT EXISTS global_question_id  UUID;    -- references global DB questions.id (no FK across DBs)

COMMENT ON COLUMN questions.is_imported_global IS
  'True if this question was copied from the Global question bank. Org users cannot edit/delete it.';
COMMENT ON COLUMN questions.global_question_id IS
  'The UUID of the source question in the Global DB. Used to prevent duplicate imports.';

-- Unique constraint prevents the same global question from being imported twice
CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_global_import
  ON questions(global_question_id)
  WHERE global_question_id IS NOT NULL;
