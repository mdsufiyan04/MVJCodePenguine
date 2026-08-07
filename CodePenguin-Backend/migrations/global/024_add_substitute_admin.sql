-- =============================================
-- CodePenguin — Migration 024 (Global)
-- Adds is_substitute_admin column to organization_members
-- Run against: codepenguin_main (global DB)
-- =============================================

ALTER TABLE organization_members
ADD COLUMN IF NOT EXISTS is_substitute_admin BOOLEAN NOT NULL DEFAULT false;
