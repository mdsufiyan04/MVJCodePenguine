-- =============================================
-- CodePenguin — Migration 019
-- Add question_type column to submissions table
-- Run against: EACH ORG's dedicated Neon project DB
-- =============================================
-- The saveAnswer service inserts question_type but the original
-- submissions table schema was missing this column, causing silent
-- INSERT failures and zero scores for all MCQ answers.

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS question_type TEXT;

-- Back-fill existing rows from the questions table
UPDATE submissions s
SET question_type = q.type::TEXT
FROM questions q
WHERE s.question_id = q.id
  AND s.question_type IS NULL;
