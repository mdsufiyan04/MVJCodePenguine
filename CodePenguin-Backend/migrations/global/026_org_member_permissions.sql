-- =============================================
-- CodePenguin — Global Migration 026
-- Add permissions JSONB column to organization_members
-- Run against: GLOBAL DB (codepenguin_main) ONLY
-- =============================================
-- Stores the per-member permission set on the membership record itself.
-- This is the source of truth for what a specific user is allowed to do.
-- Set when an invite is accepted (copied from org_invites.permissions).

ALTER TABLE organization_members
  ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN organization_members.permissions IS
  'Array of permission name strings granted to this specific member. Overrides role defaults.';
