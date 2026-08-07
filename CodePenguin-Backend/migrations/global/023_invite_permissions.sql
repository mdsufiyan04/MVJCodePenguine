-- ================================================================
-- GLOBAL Migration 023: Add permissions column to org_invites
-- Run against: GLOBAL DB (codepenguin_main) ONLY
--
-- Stores the per-member permission set chosen at invite time.
-- On accept, these are written to user_permission_overrides in the org DB.
-- ================================================================

ALTER TABLE org_invites
  ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN org_invites.permissions IS
  'Array of permission names granted to this specific invitee. Applied to user_permission_overrides on accept.';
