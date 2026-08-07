-- =============================================
-- CodePenguin — Migration 025 (Global)
-- Convert department columns from enum to TEXT
-- Reason: department_type enum is hardcoded, but departments are
--         org-specific and stored dynamically in each org DB.
--         Using TEXT allows any department code to be stored.
-- Run against: codepenguin_main (global DB)
-- =============================================

-- 1. Alter org_invites.department
ALTER TABLE org_invites
  ALTER COLUMN department TYPE TEXT USING department::TEXT;

-- 2. Alter organization_members.department
ALTER TABLE organization_members
  ALTER COLUMN department TYPE TEXT USING department::TEXT;

-- 3. Drop the now-unused enum type
DROP TYPE IF EXISTS department_type;
