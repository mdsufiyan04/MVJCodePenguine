-- =============================================
-- CodePenguin — Migration 022
-- Faculty role + department scoping fields
--
-- Run order:
--   1. 022_global_faculty_enum.sql  → against GLOBAL DB (codepenguin_main)
--   2. This file                    → against EACH ORG's dedicated Neon DB
-- =============================================

-- ── 1. Add dept_id + is_substitute_admin to assessments ──────────────────
-- assessments.dept_id: which dept owns/created this assessment (admin scoping)
-- Note: student access is still via invitees or elective enrollment, NOT dept match.

ALTER TABLE assessments
  ADD COLUMN IF NOT EXISTS dept_id   UUID REFERENCES departments(id),
  ADD COLUMN IF NOT EXISTS created_by_role TEXT;  -- snapshot of creator's role at creation time

CREATE INDEX IF NOT EXISTS idx_assessments_dept ON assessments(dept_id);

-- ── 2. Electives: add dept_id + created_by ───────────────────────────────
-- dept_id: which dept's faculty/admin manages this elective
-- created_by: org_member user_id (for faculty scoping — faculty sees only their own)

ALTER TABLE electives
  ADD COLUMN IF NOT EXISTS dept_id    UUID REFERENCES departments(id),
  ADD COLUMN IF NOT EXISTS created_by UUID;

CREATE INDEX IF NOT EXISTS idx_electives_dept       ON electives(dept_id);
CREATE INDEX IF NOT EXISTS idx_electives_created_by ON electives(created_by);

-- ── 3. Seed: ensure existing permissions rows cover faculty ───────────────
-- Migration 008 already seeds faculty permissions. This is a safe idempotent re-seed
-- in case an org was created before 008 ran.

INSERT INTO role_permissions (role, permission_id, granted)
SELECT 'faculty', id, true FROM permissions
WHERE name IN (
  'create_assessment', 'edit_assessment', 'publish_assessment', 'view_assessment',
  'create_question', 'edit_question', 'view_question',
  'view_students', 'view_all_results', 'export_results'
)
ON CONFLICT (role, permission_id) DO NOTHING;
