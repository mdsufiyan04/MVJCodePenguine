-- =============================================
-- CodePenguin — Add Departments Table to Org DBs
-- Run against: each org's dedicated Neon project DB
-- Safe to re-run (uses IF NOT EXISTS / IF NOT EXISTS)
-- =============================================

-- ── Departments Table ────────────────────────
CREATE TABLE IF NOT EXISTS departments (
  id          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  name        TEXT NOT NULL,
  code        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMP DEFAULT now(),
  updated_at  TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_departments_code ON departments(code);

-- ── Add department_id FK to student profiles ─
ALTER TABLE org_student_profiles
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id);

-- ── Add status column for soft delete ────────
ALTER TABLE org_student_profiles
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active'
  CHECK (status IN ('active', 'inactive'));
