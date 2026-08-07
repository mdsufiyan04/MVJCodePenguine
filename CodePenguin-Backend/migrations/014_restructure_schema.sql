-- =============================================
-- CodePenguin — Migration 014
-- Restructure departments, classes, and students
-- Run against: EACH ORG's dedicated Neon project DB
-- =============================================

-- 1. Departments: add UNIQUE on name (code already has UNIQUE)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_departments_name'
  ) THEN
    ALTER TABLE departments ADD CONSTRAINT uq_departments_name UNIQUE (name);
  END IF;
END $$;

-- 2. Classes: add new columns for restructured schema
ALTER TABLE classes ADD COLUMN IF NOT EXISTS dept_code TEXT;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS semester INT;

-- Migrate existing data: copy department → dept_code, year → semester
UPDATE classes SET dept_code = department WHERE department IS NOT NULL AND dept_code IS NULL;
UPDATE classes SET semester = year WHERE year IS NOT NULL AND semester IS NULL;

-- Add FK constraint (only if not already present)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_classes_dept_code'
  ) THEN
    ALTER TABLE classes ADD CONSTRAINT fk_classes_dept_code
      FOREIGN KEY (dept_code) REFERENCES departments(code);
  END IF;
END $$;

-- Drop old partial index on (name, department)
DROP INDEX IF EXISTS idx_classes_name_dept;

-- Add new unique constraint on (dept_code, semester, section)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_classes_dept_sem_sec'
  ) THEN
    ALTER TABLE classes ADD CONSTRAINT uq_classes_dept_sem_sec
      UNIQUE (dept_code, semester, section);
  END IF;
END $$;
