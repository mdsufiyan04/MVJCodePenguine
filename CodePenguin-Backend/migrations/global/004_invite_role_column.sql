-- =============================================
-- CodePenguin — Migration 004
-- Adds role + department columns for multi-role invites
-- Run against: codepenguin_main (global DB)
-- =============================================

-- 1. Add role column to org_invites
ALTER TABLE org_invites
ADD COLUMN IF NOT EXISTS role org_member_role NOT NULL DEFAULT 'super_admin';

-- 2. Create department enum
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'department_type') THEN
        CREATE TYPE department_type AS ENUM (
            'ISE',
            'CSE',
            'CS_DESIGN',
            'CS_DATA_SCIENCE',
            'AI_ML',
            'ECE',
            'EEE',
            'MECH',
            'IOT'
        );
    END IF;
END$$;

-- 3. Add department column to org_invites (nullable — not needed for super_admin invites)
ALTER TABLE org_invites
ADD COLUMN IF NOT EXISTS department department_type;

-- 4. Add department column to organization_members (nullable — super_admins may not have one)
ALTER TABLE organization_members
ADD COLUMN IF NOT EXISTS department department_type;

