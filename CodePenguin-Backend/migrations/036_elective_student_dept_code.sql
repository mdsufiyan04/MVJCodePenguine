-- =============================================
-- CodePenguin — Migration 036
-- Add dept_code to elective_students
-- Run against: each org's dedicated Neon DB
-- =============================================
-- dept_code is validated at the API layer against departments.code
-- Not enforced as a FK so we can store legacy rows (pre-migration) without errors.

ALTER TABLE elective_students
  ADD COLUMN IF NOT EXISTS dept_code TEXT;

-- Index to support filtering elective students by department
CREATE INDEX IF NOT EXISTS idx_elective_students_dept_code
  ON elective_students(dept_code);
