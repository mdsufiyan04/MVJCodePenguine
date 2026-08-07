-- =============================================
-- CodePenguin — Solution Code Per Language + Validation Status
-- Run against: GLOBAL DB
-- =============================================

-- Per-language reference solutions used by the validation pipeline.
-- Never exposed to students. Judge0 runs these to verify test case correctness.
ALTER TABLE question_code_details
  ADD COLUMN IF NOT EXISTS solution_code_per_lang JSONB DEFAULT '{}';
-- Shape: {
--   "python": "import sys\ninput = sys.stdin.readline\n\ndef solve(): ...",
--   "cpp":    "#include<bits/stdc++.h> ...",
--   "java":   "import java.util.*; ...",
--   "c":      "#include <stdio.h> ...",
--   "javascript": "const lines = ..."
-- }

-- Validation lifecycle for coding questions
ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS validation_status TEXT DEFAULT 'draft'
    CHECK (validation_status IN ('draft', 'validating', 'validated', 'needs_fix'));

-- Index: orgs should only see validated questions when browsing global bank
CREATE INDEX IF NOT EXISTS idx_questions_validation_status
  ON questions(validation_status) WHERE validation_status = 'validated';

COMMENT ON COLUMN question_code_details.solution_code_per_lang IS
  'Reference solutions per language. Used by Judge0 validation only. Never shown to students.';
COMMENT ON COLUMN questions.validation_status IS
  'draft=not yet validated, validating=pipeline running, validated=all checks passed, needs_fix=pipeline failed';
