-- =============================================
-- CodePenguin — Add source tracking to assessment_questions
-- Run against: each org's dedicated Neon project DB
-- =============================================

-- Track how each question was added to an assessment:
--   'custom'  — hand-picked by teacher
--   'random'  — auto-selected by filters
--   'batch'   — added from an uploaded batch

ALTER TABLE assessment_questions
  ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'custom';
