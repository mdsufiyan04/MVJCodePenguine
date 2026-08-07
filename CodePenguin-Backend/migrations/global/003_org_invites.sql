-- =============================================
-- CodePenguin — Migration 003
-- Creates org_invites table for super-admin onboarding
-- Run against: codepenguin_main (global DB)
-- =============================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Portable UUID generator — works on ALL PostgreSQL/Neon versions
CREATE OR REPLACE FUNCTION generate_uuidv7() RETURNS uuid
    LANGUAGE sql VOLATILE PARALLEL SAFE
    AS $$ SELECT gen_random_uuid() $$;

CREATE OR REPLACE FUNCTION idv7() RETURNS uuid
    LANGUAGE sql VOLATILE PARALLEL SAFE
    AS $$ SELECT gen_random_uuid() $$;


CREATE TABLE IF NOT EXISTS org_invites (
  id          UUID      PRIMARY KEY DEFAULT generate_uuidv7(),
  org_id      UUID      NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email       TEXT      NOT NULL,
  token       TEXT      NOT NULL UNIQUE,
  expires_at  TIMESTAMP NOT NULL,
  used        BOOLEAN   DEFAULT FALSE,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_invites_token  ON org_invites(token);
CREATE INDEX IF NOT EXISTS idx_org_invites_org_id ON org_invites(org_id);
CREATE INDEX IF NOT EXISTS idx_org_invites_email  ON org_invites(email);
