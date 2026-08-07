-- ================================================================
-- GLOBAL Migration 021: Enforce case-insensitive email uniqueness
-- Run against: GLOBAL DB (codepenguin_main) ONLY
-- ================================================================
-- The users table had a plain UNIQUE constraint on email, which is
-- case-sensitive in PostgreSQL. This means '1MJ22CS065@MVJCE.EDU.IN'
-- and '1mj22cs065@mvjce.edu.in' were treated as different users.
--
-- Fix: drop the old constraint, normalise existing emails to lowercase,
-- and create a UNIQUE index on LOWER(email) so the DB enforces it.
-- ================================================================

-- 1. Normalise all existing emails to lowercase
UPDATE users
SET email = LOWER(email)
WHERE email != LOWER(email);

-- 2. Drop the existing case-sensitive unique constraint if it exists
ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_email_key;

-- 3. Add a case-insensitive unique index
--    UNIQUE INDEX on LOWER(email) prevents duplicates at DB level.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx
    ON users (LOWER(email));
