-- =============================================
-- CodePenguin — Global Assessment Taking Support Tables
-- Run against: codepenguin_main (global DB)
-- =============================================

-- ══════════════════════════════════════════════
--  HEARTBEAT (timer persistence for resume)
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS assessment_heartbeats (
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES users(id),
  remaining_time  INT NOT NULL,
  updated_at      TIMESTAMP DEFAULT now(),
  PRIMARY KEY (assessment_id, student_id)
);

-- ══════════════════════════════════════════════
--  CODE AUTOSAVE DRAFTS
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS assessment_code_drafts (
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id     UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES users(id),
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
  student_id      UUID NOT NULL REFERENCES users(id),
  type            TEXT NOT NULL,
  message         TEXT,
  created_at      TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proctoring_assessment_student
  ON proctoring_warnings(assessment_id, student_id);
