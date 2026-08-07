-- =============================================
-- CodePenguin — Migration 023
-- Add question_type column to assessment_questions
-- Run against: EACH ORG's dedicated Neon project DB
-- =============================================
-- The createAssessment service inserts question_type into assessment_questions,
-- but the standalone addQuestions service function omitted it, causing NOT NULL
-- violations (500 errors) on POST /api/org/assessments/:id/questions.
--
-- This migration ensures the column exists with a safe default so that:
--   1. Old rows without question_type are back-filled with 'mcq'
--   2. Any INSERT that omits the column does not fail

ALTER TABLE assessment_questions
  ADD COLUMN IF NOT EXISTS question_type TEXT DEFAULT 'mcq';

-- Back-fill existing rows where question_type is NULL
-- (i.e. rows inserted before this column existed)
UPDATE assessment_questions aq
SET question_type = q.type::TEXT
FROM questions q
WHERE aq.question_id = q.id
  AND aq.question_type IS NULL;

-- Ensure source column also exists (added in migration 011 but re-checked for safety)
ALTER TABLE assessment_questions
  ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'custom';
