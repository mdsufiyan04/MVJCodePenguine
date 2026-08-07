-- =============================================
-- CodePenguin — Industry-Standard Coding Question Fields
-- Run against: GLOBAL DB + each org's Neon DB
-- =============================================
-- Adds the full set of metadata that LeetCode / HackerRank style
-- questions require: input/output format descriptions, constraints,
-- editorial approach, and per-test-case explanations (in JSONB).

ALTER TABLE question_code_details
  ADD COLUMN IF NOT EXISTS constraints   TEXT,    -- e.g. "1 ≤ N ≤ 10^5, 1 ≤ arr[i] ≤ 10^9"
  ADD COLUMN IF NOT EXISTS input_format  TEXT,    -- prose description of input format
  ADD COLUMN IF NOT EXISTS output_format TEXT,    -- prose description of expected output format
  ADD COLUMN IF NOT EXISTS editorial     TEXT,    -- editorial/approach (admin only, never shown to students)
  ADD COLUMN IF NOT EXISTS difficulty_rating DECIMAL(3,1); -- optional 1.0–5.0 numeric rating

-- test_cases JSONB schema (per element):
-- {
--   "input":           string,     -- stdin for the test
--   "expected_output": string,     -- expected stdout
--   "is_hidden":       boolean,    -- true = judge-only, not shown to student
--   "explanation":     string|null -- shown for visible samples (like LeetCode sample explanation)
--   "weight":          number|null -- optional partial score weight (default: equal weight)
-- }

COMMENT ON COLUMN question_code_details.constraints IS
  'Formal constraint list shown to students, e.g. "1 ≤ N ≤ 10^5".';
COMMENT ON COLUMN question_code_details.input_format IS
  'Prose description of the input format shown to students.';
COMMENT ON COLUMN question_code_details.output_format IS
  'Prose description of the expected output format shown to students.';
COMMENT ON COLUMN question_code_details.editorial IS
  'Internal editorial / approach notes. Never exposed to students.';
