-- =============================================
-- CodePenguin — Migration 033
-- Elective Faculty Assignment + manage_electives permission
-- Run against: each org's dedicated Neon DB
-- =============================================

-- ── 1. elective_faculty junction table ──────────────────────────
-- Maps faculty members to electives they are allowed to manage.
-- A faculty sees an elective if:
--   a) They are in this table for that elective, OR
--   b) They created it (electives.created_by = user_id)

CREATE TABLE IF NOT EXISTS elective_faculty (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    elective_id UUID NOT NULL REFERENCES electives(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL,         -- faculty's global user_id
    added_by    UUID,                  -- admin/super_admin who assigned them
    added_at    TIMESTAMP DEFAULT now(),
    UNIQUE (elective_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_elective_faculty_user     ON elective_faculty(user_id);
CREATE INDEX IF NOT EXISTS idx_elective_faculty_elective ON elective_faculty(elective_id);

-- ── 2. manage_electives permission ───────────────────────────────
-- Opt-in permission — not granted to any role by default.
-- Admin enables it per-faculty member at invite time (or via edit permissions).

INSERT INTO permissions (name, category, description) VALUES
    ('manage_electives', 'classes', 'Create and manage elective classes and their students')
ON CONFLICT (name) DO NOTHING;

-- Not seeded into role_permissions — must be granted explicitly per user.
