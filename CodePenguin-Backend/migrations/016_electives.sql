-- 016_electives.sql
-- Elective classes + student enrollment (cross-department)

CREATE TABLE IF NOT EXISTS electives (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  code        TEXT,
  created_by  UUID,
  created_at  TIMESTAMP DEFAULT now(),
  updated_at  TIMESTAMP DEFAULT now()
);

CREATE TABLE IF NOT EXISTS elective_students (
  id           SERIAL PRIMARY KEY,
  elective_id  UUID REFERENCES electives(id) ON DELETE CASCADE,
  student_id   UUID NOT NULL,
  usn          TEXT,
  full_name    TEXT,
  phone        TEXT,
  enrolled_at  TIMESTAMP DEFAULT now(),
  UNIQUE(elective_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_elective_students_elective ON elective_students(elective_id);
CREATE INDEX IF NOT EXISTS idx_elective_students_student  ON elective_students(student_id);
