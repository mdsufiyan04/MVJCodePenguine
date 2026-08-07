-- =============================================
-- CodePenguin — Migration 037: Drop Legacy Coding Question Tables
-- Run against: GLOBAL DB
-- =============================================
-- The legacy coding_questions / coding_question_metadata / global_submissions /
-- global_test_case_results tables predate the unified question bank.
-- All new coding questions live in: questions (type='coding') + question_code_details
-- These legacy tables are empty and unused — dropping them for a clean schema.
-- =============================================

-- Drop dependent tables first (FK order)
DROP TABLE IF EXISTS global_test_case_results CASCADE;
DROP TABLE IF EXISTS global_submissions         CASCADE;
DROP TABLE IF EXISTS coding_question_metadata   CASCADE;
DROP TABLE IF EXISTS coding_questions           CASCADE;

-- Confirm remaining question-related tables
SELECT table_name
FROM   information_schema.tables
WHERE  table_schema = 'public'
  AND  table_name LIKE '%question%'
ORDER  BY table_name;
