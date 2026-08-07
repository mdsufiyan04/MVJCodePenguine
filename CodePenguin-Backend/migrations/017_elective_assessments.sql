-- 017_elective_assessments.sql
-- Junction table linking assessments to elective classes

CREATE TABLE IF NOT EXISTS elective_assessments (
  elective_id    UUID NOT NULL REFERENCES electives(id) ON DELETE CASCADE,
  assessment_id  UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  assigned_at    TIMESTAMP DEFAULT now(),
  PRIMARY KEY (elective_id, assessment_id)
);

CREATE INDEX IF NOT EXISTS idx_elective_assessments_assessment ON elective_assessments(assessment_id);
CREATE INDEX IF NOT EXISTS idx_elective_assessments_elective   ON elective_assessments(elective_id);
