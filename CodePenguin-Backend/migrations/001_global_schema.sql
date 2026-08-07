-- =============================================
-- CodePenguin — Global Database Schema (v2.0)
-- Run against: codepenguin_main (your current Neon project)
-- This is the ONLY global DB. Per-org data lives in separate Neon projects.
-- =============================================

-- ── Clean slate ──────────────────────────────
DROP TABLE IF EXISTS global_test_case_results CASCADE;
DROP TABLE IF EXISTS global_submissions CASCADE;
DROP TABLE IF EXISTS coding_question_metadata CASCADE;
DROP TABLE IF EXISTS coding_questions CASCADE;
DROP TABLE IF EXISTS demo_requests CASCADE;
DROP TABLE IF EXISTS org_registration_requests CASCADE;
DROP TABLE IF EXISTS user_global_profile CASCADE;
DROP TABLE IF EXISTS otp_verification CASCADE;
DROP TABLE IF EXISTS organization_members CASCADE;
DROP TABLE IF EXISTS organizations CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Drop legacy tables from old schema
DROP TABLE IF EXISTS test_case_results CASCADE;
DROP TABLE IF EXISTS submissions CASCADE;
DROP TABLE IF EXISTS question_metadata CASCADE;
DROP TABLE IF EXISTS questions CASCADE;
DROP TABLE IF EXISTS students CASCADE;

-- Drop old types if they exist from previous migrations
DROP TYPE IF EXISTS org_member_role CASCADE;
DROP TYPE IF EXISTS org_type CASCADE;
DROP TYPE IF EXISTS org_request_status CASCADE;
DROP TYPE IF EXISTS question_type CASCADE;
DROP TYPE IF EXISTS difficulty_level CASCADE;


-- ── Extensions ───────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── UUID Generator ───────────────────────────
-- Using gen_random_uuid() (UUID v4) — works on ALL PostgreSQL versions.
-- The original bit-manipulation UUID v7 implementation broke on Neon's
-- newer clusters (BIGINT shift overflow). UUID v4 provides equivalent
-- uniqueness guarantees for CodePenguin's use case.
--
-- Both function names are kept for backward compatibility:
--   generate_uuidv7() — used in legacy migrations 001–031
--   idv7()            — canonical alias, used in migrations 032+
CREATE OR REPLACE FUNCTION generate_uuidv7() RETURNS uuid
    LANGUAGE sql VOLATILE PARALLEL SAFE
    AS $$ SELECT gen_random_uuid() $$;

CREATE OR REPLACE FUNCTION idv7() RETURNS uuid
    LANGUAGE sql VOLATILE PARALLEL SAFE
    AS $$ SELECT gen_random_uuid() $$;

-- ══════════════════════════════════════════════
--  ENUMS
-- ══════════════════════════════════════════════

CREATE TYPE org_type AS ENUM ('college', 'company');
CREATE TYPE org_member_role AS ENUM ('super_admin', 'admin', 'student', 'candidate');
CREATE TYPE org_request_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE question_type AS ENUM ('mcq', 'coding', 'short_descriptive', 'long_descriptive', 'output_based', 'debugging', 'sql_query');
CREATE TYPE difficulty_level AS ENUM ('easy', 'medium', 'hard');
CREATE TYPE neg_marking_type AS ENUM ('none', 'fixed', 'percentage');
CREATE TYPE assessment_status AS ENUM ('draft', 'scheduled', 'active', 'closed', 'archived');
CREATE TYPE invitee_status AS ENUM ('invited', 'registered', 'in_progress', 'completed', 'disqualified');

-- ══════════════════════════════════════════════
--  USERS  (global identity — one row per human)
-- ══════════════════════════════════════════════

CREATE TABLE users (
  id               UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  email            TEXT UNIQUE NOT NULL,
  name             TEXT,
  avatar_url       TEXT,
  password_hash    TEXT NULL,          -- nullable; OTP-only for v1, reserved for future
  is_platform_admin BOOLEAN DEFAULT false,
  is_active        BOOLEAN DEFAULT true,
  created_at       TIMESTAMP DEFAULT now(),
  last_login_at    TIMESTAMP
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_platform_admin ON users(is_platform_admin) WHERE is_platform_admin = true;

-- ══════════════════════════════════════════════
--  ORGANIZATIONS  (global registry)
-- ══════════════════════════════════════════════

CREATE TABLE organizations (
  id                    UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  name                  TEXT NOT NULL,
  slug                  TEXT UNIQUE NOT NULL,
  org_type              org_type NOT NULL,
  logo_url              TEXT,
  website               TEXT,
  contact_email         TEXT,
  db_connection_string  TEXT,
  restrict_domain       BOOLEAN DEFAULT true,
  allowed_domains       TEXT[] DEFAULT '{}',
  is_active             BOOLEAN DEFAULT true,
  is_approved           BOOLEAN DEFAULT false,

  -- ── Plan / Subscription ──────────────────────────────
  plan                  org_plan_type NOT NULL DEFAULT 'free',
  max_members           INT NOT NULL DEFAULT 5,     -- free: 5 | starter: 50 | pro: 200 | enterprise: -1 (unlimited)
  max_assessments       INT NOT NULL DEFAULT 1,     -- free: 1 | starter: 10 | pro: 50  | enterprise: -1 (unlimited)
  plan_activated_at     TIMESTAMP,
  plan_expires_at       TIMESTAMP,                 -- null = never expires (enterprise / lifetime)

  created_at            TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_orgs_slug ON organizations(slug);
CREATE INDEX idx_orgs_approved_active ON organizations(is_approved, is_active);
CREATE INDEX idx_orgs_plan ON organizations(plan);


-- ══════════════════════════════════════════════
--  ORGANIZATION MEMBERS  (the real permission table)
-- ══════════════════════════════════════════════
-- No role in users table. No role in JWT.
-- Role is always resolved here, per org, per request.

CREATE TABLE organization_members (
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role            org_member_role NOT NULL DEFAULT 'student',
  is_active       BOOLEAN DEFAULT true,
  joined_at       TIMESTAMP DEFAULT now(),
  PRIMARY KEY (user_id, organization_id)
);

CREATE INDEX idx_org_members_user ON organization_members(user_id);
CREATE INDEX idx_org_members_org ON organization_members(organization_id);
CREATE INDEX idx_org_members_role ON organization_members(organization_id, role);

-- ══════════════════════════════════════════════
--  OTP VERIFICATION  (global, email-based auth)
-- ══════════════════════════════════════════════

CREATE TABLE otp_verification (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL,
  otp           TEXT NOT NULL,
  created_at    TIMESTAMP DEFAULT now(),
  expires_at    TIMESTAMP NOT NULL,
  is_used       BOOLEAN DEFAULT false,
  attempt_count INT DEFAULT 0,
  locked_until  TIMESTAMP NULL
);

CREATE INDEX idx_otp_email   ON otp_verification(email);
CREATE INDEX idx_otp_expiry  ON otp_verification(expires_at);

-- ══════════════════════════════════════════════
--  USER GLOBAL PROFILE  (LeetCode-style, optional)
-- ══════════════════════════════════════════════
-- Only created when a user opts into global developer mode.

CREATE TABLE user_global_profile (
  user_id         UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username        TEXT UNIQUE NOT NULL,
  bio             TEXT,
  github_url      TEXT,
  linkedin_url    TEXT,
  rating          INT DEFAULT 0,
  problems_solved INT DEFAULT 0,
  streak          INT DEFAULT 0,
  created_at      TIMESTAMP DEFAULT now(),
  updated_at      TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_global_profile_username ON user_global_profile(username);
CREATE INDEX idx_global_profile_rating   ON user_global_profile(rating DESC);

-- ══════════════════════════════════════════════
--  ORG REGISTRATION REQUESTS
-- ══════════════════════════════════════════════
-- Submitted by anyone. Reviewed by platform admin.
-- On approval: backend calls Neon API → creates project → stores db_connection_string.

CREATE TABLE org_registration_requests (
  -- ── Identity ─────────────────────────────────────────
  id                  UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  org_name            TEXT NOT NULL,
  org_type            org_type NOT NULL,        -- 'college' | 'company'

  -- ── Contact (common to both tracks) ──────────────────
  official_email      TEXT NOT NULL,            -- institutional/company domain only
  contact_name        TEXT NOT NULL,
  contact_phone       TEXT NOT NULL,
  contact_designation TEXT,

  -- ── Location ───────────────────────────────────────
  city                TEXT NOT NULL,
  state               TEXT NOT NULL,
  country             TEXT NOT NULL DEFAULT 'India',

  -- ── Optional common fields ───────────────────────────
  website             TEXT,
  logo_url            TEXT,
  id_proof_url        TEXT,                     -- accreditation cert (college) / CIN doc (company)
  agreed_to_terms     BOOLEAN NOT NULL DEFAULT false,
  message             TEXT,

  -- ── Type-specific fields (JSONB) ───────────────────────
  -- COLLEGE keys: institution_sub_type, governance_type, org_code,
  --   affiliated_university, naac_grade, nba_accredited, final_year_students,
  --   required_access (array)
  -- COMPANY keys: company_sub_type, cin_number, gst_number,
  --   company_size, hiring_intent (array), expected_students
  metadata            JSONB NOT NULL DEFAULT '{}',

  -- ── Workflow ─────────────────────────────────────────
  requested_by        UUID REFERENCES users(id),
  status              org_request_status DEFAULT 'pending',
  reviewed_by         UUID REFERENCES users(id),
  reviewed_at         TIMESTAMP,
  rejection_reason    TEXT,
  created_at          TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_org_requests_status   ON org_registration_requests(status);
CREATE INDEX idx_org_requests_type     ON org_registration_requests(org_type);
CREATE INDEX idx_org_requests_email    ON org_registration_requests(official_email);
CREATE INDEX idx_org_requests_metadata ON org_registration_requests USING GIN(metadata);

-- ══════════════════════════════════════════════
--  GLOBAL SUBJECTS  (platform-controlled)
-- ══════════════════════════════════════════════
-- Canonical list of subjects, managed by platform admins.
-- Org DBs have their own subjects table (seeded from this).

CREATE TABLE subjects (
  id            UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  name          TEXT UNIQUE NOT NULL,             -- UPPER_SNAKE_CASE key
  display_name  TEXT NOT NULL,
  description   TEXT,
  is_active     BOOLEAN DEFAULT true,
  created_by    UUID REFERENCES users(id),
  created_at    TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_global_subjects_name   ON subjects(name);
CREATE INDEX idx_global_subjects_active ON subjects(is_active);

-- Seed default subjects
INSERT INTO subjects (name, display_name, description) VALUES
  ('CS_FUNDAMENTALS',       'CS Fundamentals',       'Programming basics, data types, control flow'),
  ('DATA_STRUCTURES',       'Data Structures',       'Arrays, Linked Lists, Trees, Graphs, Heaps'),
  ('ALGORITHMS',            'Algorithms',            'Sorting, Searching, Dynamic Programming, Greedy'),
  ('DBMS',                  'Database Management',   'SQL, Normalization, Transactions, Indexing'),
  ('OPERATING_SYSTEMS',     'Operating Systems',     'Processes, Threads, Memory Management, Scheduling'),
  ('COMPUTER_NETWORKS',     'Computer Networks',     'OSI Model, TCP/IP, HTTP, DNS, Routing'),
  ('WEB_DEVELOPMENT',       'Web Development',       'HTML, CSS, JavaScript, React, Node.js'),
  ('SOFTWARE_ENGINEERING',  'Software Engineering',  'SDLC, Design Patterns, Testing, Agile'),
  ('MATHEMATICS',           'Mathematics',           'Discrete Math, Probability, Linear Algebra')
ON CONFLICT (name) DO NOTHING;


-- ══════════════════════════════════════════════
--  UNIFIED QUESTION BANK  (platform-wide, all 7 types)
-- ══════════════════════════════════════════════

CREATE TABLE questions (
  id                     UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  type                   question_type NOT NULL,
  subject_id             UUID REFERENCES subjects(id),
  topic                  TEXT,
  difficulty             difficulty_level NOT NULL,
  title                  TEXT NOT NULL,
  description            TEXT,
  default_marks          INT NOT NULL DEFAULT 1,
  default_negative_marks DECIMAL(5,2) DEFAULT 0,
  default_negative_type  neg_marking_type DEFAULT 'none',
  tags                   TEXT[] DEFAULT '{}',
  is_reusable            BOOLEAN DEFAULT true,
  is_active              BOOLEAN DEFAULT true,
  created_by             UUID REFERENCES users(id),
  created_at             TIMESTAMP DEFAULT now(),
  updated_at             TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_questions_type       ON questions(type);
CREATE INDEX idx_questions_subject    ON questions(subject_id);
CREATE INDEX idx_questions_difficulty ON questions(difficulty);
CREATE INDEX idx_questions_active     ON questions(is_active);
CREATE INDEX idx_questions_reusable   ON questions(is_reusable) WHERE is_reusable = true;
CREATE INDEX idx_questions_tags       ON questions USING GIN(tags);

-- MCQ details + options
CREATE TABLE question_mcq_details (
  question_id            UUID PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  allow_multiple_correct BOOLEAN DEFAULT false,
  explanation            TEXT
);

CREATE TABLE question_mcq_options (
  id              UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  question_id     UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_text     TEXT NOT NULL,
  is_correct      BOOLEAN NOT NULL DEFAULT false,
  display_order   INT NOT NULL DEFAULT 0
);

CREATE INDEX idx_mcq_options_question ON question_mcq_options(question_id);

-- Code details (coding, output_based, debugging, sql_query)
CREATE TABLE question_code_details (
  question_id     UUID PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  starter_code    TEXT,
  language        TEXT,
  expected_output TEXT,
  test_cases      JSONB DEFAULT '[]',
  hints           TEXT[] DEFAULT '{}',
  solution_code   TEXT
);

-- Descriptive details (short_descriptive, long_descriptive)
CREATE TABLE question_descriptive_details (
  question_id     UUID PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  expected_answer TEXT,
  word_limit      INT,
  rubric          TEXT,
  eval_type       TEXT DEFAULT 'manual' CHECK (eval_type IN ('auto', 'manual', 'hybrid'))
);

-- ══════════════════════════════════════════════
--  ASSESSMENTS  (global practice/prep tests)
-- ══════════════════════════════════════════════

CREATE TABLE assessments (
  id                          UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  title                       TEXT NOT NULL,
  description                 TEXT,
  subject_id                  UUID REFERENCES subjects(id),
  start_time                  TIMESTAMP,
  end_time                    TIMESTAMP,
  duration_minutes            INT,
  allow_back_and_forth        BOOLEAN DEFAULT false,
  shuffle_questions           BOOLEAN DEFAULT false,
  shuffle_options             BOOLEAN DEFAULT false,
  is_open_to_all              BOOLEAN DEFAULT false,
  enable_screen_recording     BOOLEAN DEFAULT false,
  enable_video_recording      BOOLEAN DEFAULT false,
  enable_audio_recording      BOOLEAN DEFAULT false,
  negative_marking_enabled    BOOLEAN DEFAULT false,
  default_negative_type       neg_marking_type DEFAULT 'none',
  default_negative_value      DECIMAL(5,2) DEFAULT 0,
  status                      assessment_status DEFAULT 'draft',
  is_active                   BOOLEAN DEFAULT true,
  created_by                  UUID REFERENCES users(id),
  created_at                  TIMESTAMP DEFAULT now(),
  updated_at                  TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_assessments_status  ON assessments(status);
CREATE INDEX idx_assessments_active  ON assessments(is_active);
CREATE INDEX idx_assessments_time    ON assessments(start_time, end_time);
CREATE INDEX idx_assessments_subject ON assessments(subject_id);

CREATE TABLE assessment_sections (
  id                        UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id             UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  title                     TEXT NOT NULL,
  description               TEXT,
  display_order             INT NOT NULL DEFAULT 0,
  section_time_limit        INT,
  negative_marking_enabled  BOOLEAN
);

CREATE INDEX idx_sections_assessment ON assessment_sections(assessment_id);

CREATE TABLE assessment_questions (
  id                        UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id             UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  section_id                UUID REFERENCES assessment_sections(id) ON DELETE SET NULL,
  question_id               UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  display_order             INT NOT NULL DEFAULT 0,
  marks                     INT,
  negative_marking_enabled  BOOLEAN,
  negative_marking_type     neg_marking_type,
  negative_value            DECIMAL(5,2),
  partial_marking           BOOLEAN DEFAULT false
);

CREATE INDEX idx_aq_assessment ON assessment_questions(assessment_id);
CREATE INDEX idx_aq_section    ON assessment_questions(section_id);
CREATE INDEX idx_aq_question   ON assessment_questions(question_id);

CREATE TABLE assessment_invitees (
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  email           TEXT,
  full_name       TEXT,
  status          invitee_status DEFAULT 'invited',
  question_order  JSONB,
  option_seed     INT,
  invited_at      TIMESTAMP DEFAULT now(),
  started_at      TIMESTAMP,
  completed_at    TIMESTAMP,
  PRIMARY KEY (assessment_id, user_id)
);

CREATE INDEX idx_invitees_assessment ON assessment_invitees(assessment_id);
CREATE INDEX idx_invitees_user       ON assessment_invitees(user_id);
CREATE INDEX idx_invitees_status     ON assessment_invitees(status);

-- Assessment submissions (one row per question per student per assessment)
CREATE TABLE assessment_submissions (
  id             UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id  UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id    UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  student_id     UUID NOT NULL REFERENCES users(id),
  answer         JSONB,
  score          DECIMAL(7,2),
  max_score      DECIMAL(7,2),
  auto_graded    BOOLEAN DEFAULT false,
  graded_by      UUID REFERENCES users(id),
  submitted_at   TIMESTAMP DEFAULT now(),
  graded_at      TIMESTAMP,
  UNIQUE (assessment_id, question_id, student_id)
);

CREATE INDEX idx_asub_student    ON assessment_submissions(student_id);
CREATE INDEX idx_asub_assessment ON assessment_submissions(assessment_id);

CREATE TABLE assessment_results (
  id                UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  assessment_id     UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id        UUID NOT NULL REFERENCES users(id),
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
--  CODING QUESTIONS  (legacy LeetCode-style, platform-controlled)
-- ══════════════════════════════════════════════
-- Kept for backward compatibility with existing Judge0 integration.
-- New questions should use the unified question bank above.

CREATE TABLE coding_questions (
  id            UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  title         TEXT NOT NULL,
  description   TEXT NOT NULL,
  difficulty    difficulty_level NOT NULL,
  subject       TEXT NOT NULL,
  topic         TEXT,
  tags          TEXT[] DEFAULT '{}',
  marks         INT DEFAULT 1,
  time_limit    DECIMAL(5,2),                       -- seconds
  memory_limit  INT,                                -- MB
  constraints   TEXT,
  hints         TEXT,
  editorial     TEXT,
  is_active     BOOLEAN DEFAULT true,
  created_by    UUID REFERENCES users(id),
  created_at    TIMESTAMP DEFAULT now(),
  updated_at    TIMESTAMP DEFAULT now()
);

CREATE TABLE coding_question_metadata (
  question_id UUID PRIMARY KEY REFERENCES coding_questions(id) ON DELETE CASCADE,
  metadata    JSONB NOT NULL                        -- test cases, starter code, etc.
);

CREATE INDEX idx_cq_difficulty ON coding_questions(difficulty);
CREATE INDEX idx_cq_subject    ON coding_questions(subject);
CREATE INDEX idx_cq_active     ON coding_questions(is_active);
CREATE INDEX idx_cq_meta_jsonb ON coding_question_metadata USING GIN(metadata);

-- ══════════════════════════════════════════════
--  GLOBAL SUBMISSIONS  (coding questions via Judge0)
-- ══════════════════════════════════════════════

CREATE TABLE global_submissions (
  id                UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  question_id       UUID NOT NULL REFERENCES coding_questions(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_code       TEXT NOT NULL,
  language          TEXT NOT NULL,
  language_id       INT,
  status            TEXT NOT NULL DEFAULT 'queued',
  judge0_tokens     TEXT[],
  total_test_cases  INT,
  passed_test_cases INT DEFAULT 0,
  execution_time    DECIMAL(10,4),
  memory_used       DECIMAL(10,2),
  compile_output    TEXT,
  stderr            TEXT,
  created_at        TIMESTAMP DEFAULT now(),
  finished_at       TIMESTAMP
);

CREATE TABLE global_test_case_results (
  id              UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  submission_id   UUID NOT NULL REFERENCES global_submissions(id) ON DELETE CASCADE,
  test_case_index INT NOT NULL,
  judge0_token    TEXT,
  stdin           TEXT,
  expected_output TEXT,
  actual_output   TEXT,
  status          TEXT NOT NULL,
  execution_time  DECIMAL(10,4),
  memory_used     DECIMAL(10,2),
  message         TEXT
);

CREATE INDEX idx_gsub_user     ON global_submissions(user_id);
CREATE INDEX idx_gsub_question ON global_submissions(question_id);
CREATE INDEX idx_gtcr_sub      ON global_test_case_results(submission_id);

-- ══════════════════════════════════════════════
--  DEMO REQUESTS  (marketing/sales pipeline)
-- ══════════════════════════════════════════════

CREATE TABLE demo_requests (
  id                UUID PRIMARY KEY DEFAULT generate_uuidv7(),
  email             TEXT NOT NULL,
  first_name        TEXT NOT NULL,
  last_name         TEXT NOT NULL,
  company_name      TEXT NOT NULL,
  job_title         TEXT NOT NULL,
  company_size      TEXT NOT NULL,
  country           TEXT NOT NULL,
  solution_interest TEXT NOT NULL,
  status            TEXT DEFAULT 'new',
  notes             TEXT,
  created_at        TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_demo_requests_status ON demo_requests(status);
CREATE INDEX idx_demo_requests_email  ON demo_requests(email);

