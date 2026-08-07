-- =============================================
-- CodePenguin — Per-Org Database Template (v3.0)
-- Run against: each org's dedicated Neon project DB
-- Provisioned automatically when platform admin approves an org.
-- =============================================
-- NOTE: user IDs here are UUIDs that reference public.users in the GLOBAL DB.
--       There are no FK constraints to the global DB (cross-DB FKs not supported).
--       Integrity is enforced at the application layer.
-- =============================================

-- ── Extensions ───────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── UUID Generator ───────────────────────────
-- Portable across ALL PostgreSQL versions.
-- Uses gen_random_uuid() (UUID v4) — same uniqueness guarantees.
-- Both names kept for backward compatibility with existing migrations.
CREATE OR REPLACE FUNCTION generate_uuidv7() RETURNS uuid
    LANGUAGE sql VOLATILE PARALLEL SAFE
    AS $$ SELECT gen_random_uuid() $$;

CREATE OR REPLACE FUNCTION idv7() RETURNS uuid
    LANGUAGE sql VOLATILE PARALLEL SAFE
    AS $$ SELECT gen_random_uuid() $$;

-- ── Enums ────────────────────────────────────
CREATE TYPE difficulty_level  AS ENUM ('easy', 'medium', 'hard');
CREATE TYPE question_type     AS ENUM ('mcq', 'coding', 'short_descriptive', 'long_descriptive', 'output_based', 'debugging', 'sql_query');
CREATE TYPE neg_marking_type  AS ENUM ('none', 'fixed', 'percentage');
CREATE TYPE assessment_status AS ENUM ('draft', 'scheduled', 'active', 'closed', 'archived');
CREATE TYPE invitee_status    AS ENUM ('invited', 'registered', 'in_progress', 'completed', 'disqualified');

-- ══════════════════════════════════════════════
--  DEPARTMENTS
-- ══════════════════════════════════════════════

CREATE TABLE departments (
  id          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  name        TEXT NOT NULL UNIQUE,
  code        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMP DEFAULT now(),
  updated_at  TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_departments_code ON departments(code);

-- ══════════════════════════════════════════════
--  ORG STUDENT PROFILES  (college track)
-- ══════════════════════════════════════════════

CREATE TABLE org_student_profiles (
  user_id          UUID PRIMARY KEY,
  usn              TEXT UNIQUE,
  full_name        TEXT,
  branch           TEXT,
  department_id    UUID REFERENCES departments(id),
  semester         INT CHECK (semester BETWEEN 1 AND 8),
  section          TEXT,
  cgpa             DECIMAL(4,2) CHECK (cgpa BETWEEN 0 AND 10),
  admission_year   INT,
  graduation_year  INT,
  phone            TEXT,
  is_placed        BOOLEAN DEFAULT false,
  status           TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  extra            JSONB DEFAULT '{}',
  created_at       TIMESTAMP DEFAULT now(),
  updated_at       TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_student_profiles_usn    ON org_student_profiles(usn);
CREATE INDEX idx_student_profiles_branch ON org_student_profiles(branch);
CREATE INDEX idx_student_profiles_dept   ON org_student_profiles(department_id);

-- ══════════════════════════════════════════════
--  ORG CANDIDATE PROFILES  (company track)
-- ══════════════════════════════════════════════

CREATE TABLE org_candidate_profiles (
  user_id            UUID PRIMARY KEY,
  resume_url         TEXT,
  skills             TEXT[] DEFAULT '{}',
  experience_years   DECIMAL(3,1) DEFAULT 0,
  current_company    TEXT,
  linkedin_url       TEXT,
  github_url         TEXT,
  notice_period_days INT,
  extra              JSONB DEFAULT '{}',
  created_at         TIMESTAMP DEFAULT now(),
  updated_at         TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_candidate_profiles_skills ON org_candidate_profiles USING GIN(skills);

-- ══════════════════════════════════════════════
--  SUBJECTS
-- ══════════════════════════════════════════════
-- Extensible subject registry. Seeded with defaults on org creation.

CREATE TABLE subjects (
  id            UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  name          TEXT UNIQUE NOT NULL,             -- UPPER_SNAKE_CASE key, e.g. COMPUTER_SCIENCE
  display_name  TEXT NOT NULL,                    -- "Computer Science"
  description   TEXT,
  is_active     BOOLEAN DEFAULT true,
  created_by    UUID NOT NULL,                    -- global users.id
  created_at    TIMESTAMP DEFAULT now()
);

-- ══════════════════════════════════════════════
--  QUESTIONS  (unified question bank)
-- ══════════════════════════════════════════════
-- All 7 question types share this table.
-- Type-specific data is in companion tables below.

CREATE TABLE questions (
  id                    UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  type                  question_type NOT NULL,
  subject_id            UUID REFERENCES subjects(id),
  topic                 TEXT,
  difficulty            difficulty_level NOT NULL,
  title                 TEXT NOT NULL,
  description           TEXT,
  default_marks         INT NOT NULL DEFAULT 1,
  default_negative_marks DECIMAL(5,2) DEFAULT 0,
  default_negative_type neg_marking_type DEFAULT 'none',
  tags                  TEXT[] DEFAULT '{}',
  is_reusable           BOOLEAN DEFAULT true,       -- false = assessment-only inline question
  is_active             BOOLEAN DEFAULT true,
  created_by            UUID NOT NULL,
  created_at            TIMESTAMP DEFAULT now(),
  updated_at            TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_questions_type       ON questions(type);
CREATE INDEX idx_questions_subject    ON questions(subject_id);
CREATE INDEX idx_questions_difficulty ON questions(difficulty);
CREATE INDEX idx_questions_active     ON questions(is_active);
CREATE INDEX idx_questions_reusable   ON questions(is_reusable) WHERE is_reusable = true;
CREATE INDEX idx_questions_tags       ON questions USING GIN(tags);

-- ══════════════════════════════════════════════
--  MCQ DETAILS + OPTIONS  (for type = 'mcq')
-- ══════════════════════════════════════════════

CREATE TABLE question_mcq_details (
  question_id              UUID PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  allow_multiple_correct   BOOLEAN DEFAULT false,
  explanation              TEXT                       -- shown after answering
);

CREATE TABLE question_mcq_options (
  id              UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  question_id     UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_text     TEXT NOT NULL,
  is_correct      BOOLEAN NOT NULL DEFAULT false,
  display_order   INT NOT NULL DEFAULT 0
);

CREATE INDEX idx_mcq_options_question ON question_mcq_options(question_id);

-- ══════════════════════════════════════════════
--  CODE DETAILS  (for coding, output_based, debugging, sql_query)
-- ══════════════════════════════════════════════

CREATE TABLE question_code_details (
  question_id     UUID PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  starter_code    TEXT,                            -- boilerplate given to student
  language        TEXT,                            -- e.g. "javascript", "python", "sql"
  expected_output TEXT,                            -- for output_based questions
  test_cases      JSONB DEFAULT '[]',             -- [{input, expected_output, is_hidden, weight}]
  hints           TEXT[] DEFAULT '{}',
  solution_code   TEXT                             -- teacher's reference solution (never shown to students)
);

-- ══════════════════════════════════════════════
--  DESCRIPTIVE DETAILS  (for short_descriptive, long_descriptive)
-- ══════════════════════════════════════════════

CREATE TABLE question_descriptive_details (
  question_id     UUID PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  expected_answer TEXT,
  word_limit      INT,                            -- null = no limit
  rubric          TEXT,                           -- grading criteria for manual eval
  eval_type       TEXT DEFAULT 'manual' CHECK (eval_type IN ('auto', 'manual', 'hybrid'))
);

-- ══════════════════════════════════════════════
--  ASSESSMENTS
-- ══════════════════════════════════════════════

CREATE TABLE assessments (
  id                          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  title                       TEXT NOT NULL,
  description                 TEXT,
  subject_id                  UUID REFERENCES subjects(id),

  -- Timing
  start_time                  TIMESTAMP,
  end_time                    TIMESTAMP,
  duration_minutes            INT,

  -- Behaviour
  allow_back_and_forth        BOOLEAN DEFAULT false,
  shuffle_questions           BOOLEAN DEFAULT false,     -- per-student question order randomization
  shuffle_options             BOOLEAN DEFAULT false,     -- per-student MCQ option order randomization
  is_open_to_all              BOOLEAN DEFAULT false,     -- true = all org members can take it (no invite needed)

  -- Proctoring
  enable_screen_recording     BOOLEAN DEFAULT false,
  enable_video_recording      BOOLEAN DEFAULT false,
  enable_audio_recording      BOOLEAN DEFAULT false,

  -- Negative marking defaults (overridable per-question)
  negative_marking_enabled    BOOLEAN DEFAULT false,
  default_negative_type       neg_marking_type DEFAULT 'none',
  default_negative_value      DECIMAL(5,2) DEFAULT 0,

  -- Status
  status                      assessment_status DEFAULT 'draft',
  is_active                   BOOLEAN DEFAULT true,
  created_by                  UUID NOT NULL,
  created_at                  TIMESTAMP DEFAULT now(),
  updated_at                  TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_assessments_status    ON assessments(status);
CREATE INDEX idx_assessments_active    ON assessments(is_active);
CREATE INDEX idx_assessments_time      ON assessments(start_time, end_time);
CREATE INDEX idx_assessments_subject   ON assessments(subject_id);

-- ══════════════════════════════════════════════
--  ASSESSMENT SECTIONS (optional grouping)
-- ══════════════════════════════════════════════

CREATE TABLE assessment_sections (
  id                        UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id             UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  title                     TEXT NOT NULL,
  description               TEXT,
  display_order             INT NOT NULL DEFAULT 0,
  section_time_limit        INT,                   -- minutes, null = no separate limit
  negative_marking_enabled  BOOLEAN                -- null = inherit from assessment
);

CREATE INDEX idx_sections_assessment ON assessment_sections(assessment_id);

-- ══════════════════════════════════════════════
--  ASSESSMENT ↔ QUESTION JUNCTION
-- ══════════════════════════════════════════════

CREATE TABLE assessment_questions (
  id                        UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id             UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  section_id                UUID REFERENCES assessment_sections(id) ON DELETE SET NULL,
  question_id               UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  display_order             INT NOT NULL DEFAULT 0,

  -- Per-question scoring overrides (null = inherit from question/assessment defaults)
  marks                     INT,
  negative_marking_enabled  BOOLEAN,
  negative_marking_type     neg_marking_type,
  negative_value            DECIMAL(5,2),
  partial_marking           BOOLEAN DEFAULT false
);

CREATE INDEX idx_aq_assessment ON assessment_questions(assessment_id);
CREATE INDEX idx_aq_section    ON assessment_questions(section_id);
CREATE INDEX idx_aq_question   ON assessment_questions(question_id);

-- ══════════════════════════════════════════════
--  ASSESSMENT INVITEES
-- ══════════════════════════════════════════════
-- Tracks who is invited/participating in an assessment.
-- question_order stores the per-student shuffled order (anti-cheat).

CREATE TABLE assessment_invitees (
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL,                   -- global users.id
  email           TEXT,
  full_name       TEXT,
  status          invitee_status DEFAULT 'invited',
  question_order  JSONB,                           -- shuffled question_id + option orders
  option_seed     INT,                             -- seed for reproducible option shuffling
  invited_at      TIMESTAMP DEFAULT now(),
  started_at      TIMESTAMP,
  completed_at    TIMESTAMP,
  PRIMARY KEY (assessment_id, user_id)
);

CREATE INDEX idx_invitees_assessment ON assessment_invitees(assessment_id);
CREATE INDEX idx_invitees_user       ON assessment_invitees(user_id);
CREATE INDEX idx_invitees_status     ON assessment_invitees(status);

-- ══════════════════════════════════════════════
--  CLASSES  (college orgs only)
-- ══════════════════════════════════════════════

CREATE TABLE classes (
  id          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  dept_code   TEXT NOT NULL REFERENCES departments(code),
  semester    INT NOT NULL,
  section     TEXT NOT NULL,
  is_active   BOOLEAN DEFAULT true,
  created_by  UUID NOT NULL,
  created_at  TIMESTAMP DEFAULT now(),
  UNIQUE (dept_code, semester, section)
);

CREATE TABLE class_students (
  class_id    UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id  UUID NOT NULL,
  enrolled_at TIMESTAMP DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);

CREATE TABLE class_assessments (
  class_id      UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  assigned_at   TIMESTAMP DEFAULT now(),
  PRIMARY KEY (class_id, assessment_id)
);

CREATE INDEX idx_class_students_student        ON class_students(student_id);
CREATE INDEX idx_class_assessments_assessment   ON class_assessments(assessment_id);

-- ══════════════════════════════════════════════
--  HIRING DRIVES  (company orgs only)
-- ══════════════════════════════════════════════

CREATE TABLE hiring_drives (
  id          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  title       TEXT NOT NULL,
  description TEXT,
  status      TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed')),
  start_time  TIMESTAMP,
  end_time    TIMESTAMP,
  is_active   BOOLEAN DEFAULT true,
  created_by  UUID NOT NULL,
  created_at  TIMESTAMP DEFAULT now(),
  updated_at  TIMESTAMP DEFAULT now()
);

CREATE TABLE drive_candidates (
  drive_id      UUID NOT NULL REFERENCES hiring_drives(id) ON DELETE CASCADE,
  candidate_id  UUID NOT NULL,
  status        TEXT DEFAULT 'invited' CHECK (status IN ('invited', 'registered', 'completed', 'disqualified')),
  invited_at    TIMESTAMP DEFAULT now(),
  PRIMARY KEY (drive_id, candidate_id)
);

CREATE TABLE drive_assessments (
  drive_id      UUID NOT NULL REFERENCES hiring_drives(id) ON DELETE CASCADE,
  assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  assigned_at   TIMESTAMP DEFAULT now(),
  PRIMARY KEY (drive_id, assessment_id)
);

CREATE INDEX idx_drive_candidates_candidate ON drive_candidates(candidate_id);
CREATE INDEX idx_hiring_drives_status       ON hiring_drives(status);

-- ══════════════════════════════════════════════
--  SUBMISSIONS  (one row per question per student per assessment)
-- ══════════════════════════════════════════════

CREATE TABLE submissions (
  id             UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id  UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id    UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  student_id     UUID NOT NULL,

  -- Flexible answer storage:
  --   MCQ:        { "selected_options": [0, 2] }
  --   Coding:     { "code": "...", "language": "python" }
  --   Theory:     { "text": "..." }
  --   SQL:        { "query": "SELECT ..." }
  --   Output:     { "answer": "42" }
  --   Debugging:  { "fixed_code": "..." }
  answer         JSONB,

  score          DECIMAL(7,2),
  max_score      DECIMAL(7,2),
  auto_graded    BOOLEAN DEFAULT false,
  graded_by      UUID,
  submitted_at   TIMESTAMP DEFAULT now(),
  graded_at      TIMESTAMP,

  UNIQUE (assessment_id, question_id, student_id)
);

CREATE INDEX idx_submissions_student    ON submissions(student_id);
CREATE INDEX idx_submissions_assessment ON submissions(assessment_id);
CREATE INDEX idx_submissions_graded     ON submissions(auto_graded, graded_at);

-- ══════════════════════════════════════════════
--  ASSESSMENT RESULTS  (aggregated per student per assessment)
-- ══════════════════════════════════════════════

CREATE TABLE assessment_results (
  id                UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id     UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id        UUID NOT NULL,
  total_score       DECIMAL(7,2) DEFAULT 0,
  max_score         DECIMAL(7,2) DEFAULT 0,
  percentage        DECIMAL(5,2),
  rank              INT,
  started_at        TIMESTAMP,
  completed_at      TIMESTAMP,
  time_taken_seconds INT,
  UNIQUE (assessment_id, student_id)
);

CREATE INDEX idx_results_assessment ON assessment_results(assessment_id);
CREATE INDEX idx_results_student    ON assessment_results(student_id);

-- ══════════════════════════════════════════════
--  SEED DEFAULT SUBJECTS
-- ══════════════════════════════════════════════

INSERT INTO subjects (name, display_name, description, created_by) VALUES
  ('COMPUTER_SCIENCE',   'Computer Science',   'Programming, algorithms, data structures',     '00000000-0000-0000-0000-000000000000'),
  ('MATHEMATICS',        'Mathematics',        'Calculus, algebra, statistics',                 '00000000-0000-0000-0000-000000000000'),
  ('APTITUDE',           'Aptitude',           'Quantitative aptitude and reasoning',           '00000000-0000-0000-0000-000000000000'),
  ('LOGICAL_REASONING',  'Logical Reasoning',  'Logical and analytical reasoning',              '00000000-0000-0000-0000-000000000000'),
  ('DATA_SCIENCE',       'Data Science',       'ML, AI, data analysis',                         '00000000-0000-0000-0000-000000000000'),
  ('ELECTRONICS',        'Electronics',        'Circuit theory, embedded systems',              '00000000-0000-0000-0000-000000000000'),
  ('MECHANICAL',         'Mechanical',         'Mechanics, thermodynamics, manufacturing',      '00000000-0000-0000-0000-000000000000'),
  ('CIVIL',              'Civil',              'Structural engineering, surveying',              '00000000-0000-0000-0000-000000000000'),
  ('GENERAL',            'General',            'General knowledge and miscellaneous',            '00000000-0000-0000-0000-000000000000')
ON CONFLICT (name) DO NOTHING;
