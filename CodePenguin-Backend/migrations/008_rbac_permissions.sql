-- =============================================
-- CodePenguin — Org DB: RBAC Permission System
-- Run against: each org's dedicated Neon DB
-- =============================================

-- ══════════════════════════════════════════════
--  PERMISSIONS (master list)
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS permissions (
  id          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  name        TEXT UNIQUE NOT NULL,          -- machine key, e.g. 'create_assessment'
  category    TEXT NOT NULL,                  -- grouping: 'assessments', 'questions', etc.
  description TEXT
);

-- ══════════════════════════════════════════════
--  ROLE → PERMISSION MAPPINGS
-- ══════════════════════════════════════════════
-- Per-org customizable. Each org starts with default grants (seeded below).

CREATE TABLE IF NOT EXISTS role_permissions (
  id            UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  role          TEXT NOT NULL,                -- 'super_admin', 'admin', 'faculty', 'student'
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted       BOOLEAN DEFAULT true,
  UNIQUE (role, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_perms_role ON role_permissions(role);

-- ══════════════════════════════════════════════
--  USER-LEVEL PERMISSION OVERRIDES
-- ══════════════════════════════════════════════
-- Individual user overrides (takes priority over role_permissions).

CREATE TABLE IF NOT EXISTS user_permission_overrides (
  id            UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  user_id       UUID NOT NULL,                -- global users.id
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted       BOOLEAN DEFAULT true,
  UNIQUE (user_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_user_overrides_user ON user_permission_overrides(user_id);

-- ══════════════════════════════════════════════
--  SEED: Permission definitions
-- ══════════════════════════════════════════════

INSERT INTO permissions (name, category, description) VALUES
  ('create_assessment', 'assessments', 'Create new assessments'),
  ('edit_assessment',   'assessments', 'Edit existing assessments'),
  ('delete_assessment', 'assessments', 'Delete/archive assessments'),
  ('publish_assessment','assessments', 'Publish assessments (draft → active)'),
  ('view_assessment',   'assessments', 'View assessment details'),
  ('create_question',   'questions',   'Create new questions'),
  ('edit_question',     'questions',   'Edit existing questions'),
  ('delete_question',   'questions',   'Delete/deactivate questions'),
  ('view_question',     'questions',   'View question bank'),
  ('manage_students',   'users',       'Manage student accounts and enrollment'),
  ('view_students',     'users',       'View student list'),
  ('manage_faculty',    'users',       'Manage faculty members'),
  ('view_faculty',      'users',       'View faculty list'),
  ('view_own_results',  'results',     'View own assessment results'),
  ('view_all_results',  'results',     'View all students'' results'),
  ('export_results',    'results',     'Export results as CSV/PDF')
ON CONFLICT (name) DO NOTHING;

-- ══════════════════════════════════════════════
--  SEED: Default role→permission grants
-- ══════════════════════════════════════════════

-- super_admin: ALL permissions
INSERT INTO role_permissions (role, permission_id, granted)
SELECT 'super_admin', id, true FROM permissions
ON CONFLICT (role, permission_id) DO NOTHING;

-- admin: everything except manage_faculty and delete_assessment
INSERT INTO role_permissions (role, permission_id, granted)
SELECT 'admin', id, true FROM permissions
WHERE name NOT IN ('manage_faculty', 'delete_assessment')
ON CONFLICT (role, permission_id) DO NOTHING;

-- faculty: create/edit/publish/view assessments + questions, view students, results
INSERT INTO role_permissions (role, permission_id, granted)
SELECT 'faculty', id, true FROM permissions
WHERE name IN (
  'create_assessment', 'edit_assessment', 'publish_assessment', 'view_assessment',
  'create_question', 'edit_question', 'view_question',
  'view_students', 'view_all_results', 'export_results'
)
ON CONFLICT (role, permission_id) DO NOTHING;

-- student: view-only
INSERT INTO role_permissions (role, permission_id, granted)
SELECT 'student', id, true FROM permissions
WHERE name IN ('view_assessment', 'view_own_results')
ON CONFLICT (role, permission_id) DO NOTHING;

-- candidate: same as student
INSERT INTO role_permissions (role, permission_id, granted)
SELECT 'candidate', id, true FROM permissions
WHERE name IN ('view_assessment', 'view_own_results')
ON CONFLICT (role, permission_id) DO NOTHING;
