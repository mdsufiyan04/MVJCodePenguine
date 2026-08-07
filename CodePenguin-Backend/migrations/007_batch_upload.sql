-- =============================================
-- CodePenguin — Org DB: Question Batch Upload Support
-- Run against: each org's dedicated Neon DB
-- =============================================

-- ══════════════════════════════════════════════
--  QUESTION UPLOAD BATCHES
-- ══════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS question_upload_batches (
  id              UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  uploaded_by     UUID NOT NULL,                    -- global users.id
  file_name       TEXT NOT NULL,
  total_count     INT NOT NULL DEFAULT 0,
  success_count   INT NOT NULL DEFAULT 0,
  skipped_count   INT NOT NULL DEFAULT 0,
  error_count     INT NOT NULL DEFAULT 0,
  status          TEXT DEFAULT 'processing'
                  CHECK (status IN ('processing', 'completed', 'failed')),
  errors          JSONB DEFAULT '[]',               -- [{row, message}]
  created_at      TIMESTAMP DEFAULT now(),
  deleted_at      TIMESTAMP                         -- soft delete
);

CREATE INDEX IF NOT EXISTS idx_batches_uploaded_by ON question_upload_batches(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_batches_status      ON question_upload_batches(status);

-- Link questions back to the batch they came from (NULL = manually created)
ALTER TABLE questions ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES question_upload_batches(id);
CREATE INDEX IF NOT EXISTS idx_questions_batch ON questions(batch_id) WHERE batch_id IS NOT NULL;
