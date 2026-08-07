-- =============================================
-- CodePenguin — Global DB: Add 'faculty' role
-- Run against: codepenguin_main (global Neon project)
-- =============================================

-- Add 'faculty' to the org_member_role enum
-- ALTER TYPE ... ADD VALUE is safe and idempotent with IF NOT EXISTS
ALTER TYPE org_member_role ADD VALUE IF NOT EXISTS 'faculty' AFTER 'admin';
