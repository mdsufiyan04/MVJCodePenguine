-- ================================================================
-- GLOBAL Migration 022: Add 'faculty' to org_member_role enum
-- Run against: GLOBAL DB (codepenguin_main) ONLY
--
-- Must run BEFORE org-level 022_faculty_and_dept_scoping.sql
-- because that migration adds faculty to role_permissions which
-- validates against this enum at the app layer.
-- ================================================================

-- PostgreSQL requires ADD VALUE for enums to be outside transactions.
-- Using IF NOT EXISTS so it's safe to re-run.
ALTER TYPE org_member_role ADD VALUE IF NOT EXISTS 'faculty';
