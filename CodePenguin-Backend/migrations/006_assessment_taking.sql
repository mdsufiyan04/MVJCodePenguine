-- =============================================
-- CodePenguin — Assessment Taking Support Tables
-- Run against: each org's dedicated Neon project DB
-- =============================================

-- ══════════════════════════════════════════════
--  HEARTBEAT (timer persistence for resume)
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS assessment_heartbeats (
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL,
  remaining_time  INT NOT NULL,              -- seconds remaining
  updated_at      TIMESTAMP DEFAULT now(),
  PRIMARY KEY (assessment_id, student_id)
);

-- ══════════════════════════════════════════════
--  CODE AUTOSAVE DRAFTS (protect against reload)
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS assessment_code_drafts (
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id     UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL,
  language        TEXT NOT NULL,
  code            TEXT NOT NULL DEFAULT '',
  updated_at      TIMESTAMP DEFAULT now(),
  PRIMARY KEY (assessment_id, question_id, student_id)
);

-- ══════════════════════════════════════════════
--  PROCTORING WARNINGS
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS proctoring_warnings (
  id              UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL,
  type            TEXT NOT NULL,              -- TAB_SWITCH, FACE_NOT_VISIBLE, COPY_PASTE, etc.
  message         TEXT,
  created_at      TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proctoring_assessment_student
  ON proctoring_warnings(assessment_id, student_id);

-- ══════════════════════════════════════════════
--  ADD submitted_at TO assessment_invitees (if missing)
-- ══════════════════════════════════════════════

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'assessment_invitees' AND column_name = 'submitted_at'
  ) THEN
    ALTER TABLE assessment_invitees ADD COLUMN submitted_at TIMESTAMP;
  END IF;
END $$;
