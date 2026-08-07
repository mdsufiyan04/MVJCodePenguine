-- =============================================
-- CodePenguin — Migration 005
-- Adds department to classes and ensures org_student_profiles.branch aligns
-- Run against: EACH ORG's dedicated Neon project DB
-- =============================================

-- 1. Add department column to classes (links class to a department)
ALTER TABLE classes
ADD COLUMN IF NOT EXISTS department TEXT;

-- 2. Add unique constraint on class name + department to prevent duplicates
-- A class like "7A" in CSE is different from "7A" in ISE
CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_name_dept
ON classes(name, department)
WHERE department IS NOT NULL;
