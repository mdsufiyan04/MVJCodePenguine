-- =============================================
-- CodePenguin — Coding Question Resource Limits
-- Run against: GLOBAL DB + each org's Neon DB
-- =============================================

-- Add execution resource limit columns to question_code_details.
-- These map directly to Judge0 submission parameters.
-- Defaults mirror current hardcoded values in assessment-taking.service.js.

ALTER TABLE question_code_details
  ADD COLUMN IF NOT EXISTS cpu_time_limit  DECIMAL(5,2) DEFAULT 5.0,   -- seconds (max CPU time per test)
  ADD COLUMN IF NOT EXISTS memory_limit    INT          DEFAULT 256000; -- kilobytes (256 MB default)

COMMENT ON COLUMN question_code_details.cpu_time_limit IS
  'Max CPU time (seconds) per test case. Passed directly to Judge0.';
COMMENT ON COLUMN question_code_details.memory_limit IS
  'Max memory (kilobytes) per test case. Passed directly to Judge0. Default 256MB.';
