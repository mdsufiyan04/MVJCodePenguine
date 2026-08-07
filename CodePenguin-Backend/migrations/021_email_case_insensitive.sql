-- ================================================================
-- Migration 021: MOVED TO migrations/global/021_email_case_insensitive.sql
--
-- This migration targets the GLOBAL DB (users table) and must be run
-- via: node scripts/migrate-global.js
--
-- This file is kept as a no-op so existing org _migrations records
-- remain valid and the org migrator skips it cleanly.
-- ================================================================
SELECT 1; -- no-op
