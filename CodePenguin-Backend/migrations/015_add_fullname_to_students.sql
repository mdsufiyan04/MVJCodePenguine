-- 015_add_fullname_to_students.sql
-- Adds full_name column to org_student_profiles so name is stored locally in the org DB

ALTER TABLE org_student_profiles
ADD COLUMN IF NOT EXISTS full_name TEXT;
