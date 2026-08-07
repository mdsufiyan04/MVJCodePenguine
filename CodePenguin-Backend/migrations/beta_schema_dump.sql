--
-- PostgreSQL database dump
--

-- Dumped from database version 17.8 (a284a84)
-- Dumped by pg_dump version 17.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: abc_college; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA abc_college;


--
-- Name: mvjce; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA mvjce;


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: assessment_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.assessment_status AS ENUM (
    'draft',
    'scheduled',
    'active',
    'closed',
    'archived'
);


--
-- Name: difficulty_level; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.difficulty_level AS ENUM (
    'easy',
    'medium',
    'hard'
);


--
-- Name: invitee_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.invitee_status AS ENUM (
    'invited',
    'registered',
    'in_progress',
    'completed',
    'disqualified'
);


--
-- Name: neg_marking_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.neg_marking_type AS ENUM (
    'none',
    'fixed',
    'percentage'
);


--
-- Name: org_member_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.org_member_role AS ENUM (
    'super_admin',
    'admin',
    'faculty',
    'student',
    'candidate'
);


--
-- Name: org_plan_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.org_plan_type AS ENUM (
    'free',
    'starter',
    'pro',
    'enterprise'
);


--
-- Name: org_request_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.org_request_status AS ENUM (
    'pending',
    'approved',
    'rejected'
);


--
-- Name: org_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.org_type AS ENUM (
    'college',
    'company'
);


--
-- Name: question_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.question_type AS ENUM (
    'coding',
    'mcq',
    'theory',
    'sql',
    'output',
    'debugging',
    'short_descriptive',
    'long_descriptive',
    'output_based',
    'sql_query'
);


--
-- Name: submission_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.submission_status AS ENUM (
    'queued',
    'processing',
    'accepted',
    'wrong_answer',
    'time_limit_exceeded',
    'memory_limit_exceeded',
    'runtime_error',
    'compilation_error',
    'internal_error'
);


--
-- Name: generate_uuidv7(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.generate_uuidv7() RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  unix_ts_ms BIGINT;
  buffer     BYTEA;
BEGIN
  unix_ts_ms = (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT;
  buffer = E'\\000000000000000000000000000000000000'::BYTEA;
  buffer = set_byte(buffer, 0, (unix_ts_ms >> 40)::INT & 255);
  buffer = set_byte(buffer, 1, (unix_ts_ms >> 32)::INT & 255);
  buffer = set_byte(buffer, 2, (unix_ts_ms >> 24)::INT & 255);
  buffer = set_byte(buffer, 3, (unix_ts_ms >> 16)::INT & 255);
  buffer = set_byte(buffer, 4, (unix_ts_ms >> 8)::INT & 255);
  buffer = set_byte(buffer, 5, unix_ts_ms::INT & 255);
  buffer = overlay(buffer PLACING gen_random_bytes(10) FROM 7);
  buffer = set_byte(buffer, 6, (b'0111' || get_byte(buffer, 6)::BIT(4))::BIT(8)::INT);
  buffer = set_byte(buffer, 8, (b'10' || get_byte(buffer, 8)::BIT(6))::BIT(8)::INT);
  RETURN encode(buffer, 'hex')::UUID;
END
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: mcq_questions; Type: TABLE; Schema: abc_college; Owner: -
--

CREATE TABLE abc_college.mcq_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    subject character varying(100),
    topic character varying(100),
    marks integer DEFAULT 1,
    options jsonb NOT NULL,
    correct_option integer NOT NULL,
    negative_marks numeric(3,2) DEFAULT 0,
    tags text[] DEFAULT '{}'::text[],
    is_active boolean DEFAULT true,
    created_by integer,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: theory_questions; Type: TABLE; Schema: abc_college; Owner: -
--

CREATE TABLE abc_college.theory_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    subject character varying(100),
    topic character varying(100),
    marks integer DEFAULT 1,
    expected_answer text,
    evaluation_type character varying(50) DEFAULT 'manual'::character varying,
    tags text[] DEFAULT '{}'::text[],
    is_active boolean DEFAULT true,
    created_by integer,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: mcq_questions; Type: TABLE; Schema: mvjce; Owner: -
--

CREATE TABLE mvjce.mcq_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    subject character varying(100),
    topic character varying(100),
    marks integer DEFAULT 1,
    options jsonb NOT NULL,
    correct_option integer NOT NULL,
    negative_marks numeric(3,2) DEFAULT 0,
    tags text[] DEFAULT '{}'::text[],
    is_active boolean DEFAULT true,
    created_by integer,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: theory_questions; Type: TABLE; Schema: mvjce; Owner: -
--

CREATE TABLE mvjce.theory_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    subject character varying(100),
    topic character varying(100),
    marks integer DEFAULT 1,
    expected_answer text,
    evaluation_type character varying(50) DEFAULT 'manual'::character varying,
    tags text[] DEFAULT '{}'::text[],
    is_active boolean DEFAULT true,
    created_by integer,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: _global_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._global_migrations (
    id integer NOT NULL,
    filename text NOT NULL,
    applied_at timestamp with time zone DEFAULT now()
);


--
-- Name: _global_migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public._global_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: _global_migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public._global_migrations_id_seq OWNED BY public._global_migrations.id;


--
-- Name: assessment_code_drafts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_code_drafts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    assessment_id uuid NOT NULL,
    question_id uuid NOT NULL,
    student_id uuid NOT NULL,
    language text,
    code text,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: assessment_heartbeats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_heartbeats (
    assessment_id uuid NOT NULL,
    student_id uuid NOT NULL,
    remaining_time integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: assessment_invitees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_invitees (
    assessment_id uuid NOT NULL,
    user_id uuid,
    email text,
    full_name text,
    status public.invitee_status DEFAULT 'invited'::public.invitee_status,
    question_order jsonb,
    option_seed integer,
    invited_at timestamp without time zone DEFAULT now(),
    started_at timestamp without time zone,
    completed_at timestamp without time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: assessment_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    assessment_id uuid NOT NULL,
    section_id uuid,
    question_id uuid NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    marks integer,
    negative_marking_enabled boolean,
    negative_marking_type public.neg_marking_type,
    negative_value numeric(5,2),
    partial_marking boolean DEFAULT false
);


--
-- Name: assessment_results; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_results (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    assessment_id uuid NOT NULL,
    student_id uuid NOT NULL,
    total_score numeric(7,2) DEFAULT 0,
    max_score numeric(7,2) DEFAULT 0,
    percentage numeric(5,2),
    rank integer,
    started_at timestamp without time zone,
    completed_at timestamp without time zone,
    time_taken_seconds integer
);


--
-- Name: assessment_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_sections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    assessment_id uuid NOT NULL,
    title text NOT NULL,
    description text,
    display_order integer DEFAULT 0 NOT NULL,
    section_time_limit integer,
    negative_marking_enabled boolean
);


--
-- Name: assessment_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    assessment_id uuid NOT NULL,
    question_id uuid NOT NULL,
    student_id uuid NOT NULL,
    answer jsonb,
    score numeric(7,2),
    max_score numeric(7,2),
    auto_graded boolean DEFAULT false,
    graded_by uuid,
    submitted_at timestamp without time zone DEFAULT now(),
    graded_at timestamp without time zone
);


--
-- Name: assessments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    subject_id uuid,
    start_time timestamp without time zone,
    end_time timestamp without time zone,
    duration_minutes integer,
    allow_back_and_forth boolean DEFAULT false,
    shuffle_questions boolean DEFAULT false,
    shuffle_options boolean DEFAULT false,
    is_open_to_all boolean DEFAULT false,
    enable_screen_recording boolean DEFAULT false,
    enable_video_recording boolean DEFAULT false,
    enable_audio_recording boolean DEFAULT false,
    negative_marking_enabled boolean DEFAULT false,
    default_negative_type public.neg_marking_type DEFAULT 'none'::public.neg_marking_type,
    default_negative_value numeric(5,2) DEFAULT 0,
    status public.assessment_status DEFAULT 'draft'::public.assessment_status,
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: coding_question_metadata; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coding_question_metadata (
    question_id uuid NOT NULL,
    metadata jsonb NOT NULL
);


--
-- Name: coding_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coding_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text NOT NULL,
    difficulty public.difficulty_level NOT NULL,
    subject text NOT NULL,
    topic text,
    tags text[] DEFAULT '{}'::text[],
    marks integer DEFAULT 1,
    time_limit numeric(5,2),
    memory_limit integer,
    constraints text,
    hints text,
    editorial text,
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: demo_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.demo_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    company_name text NOT NULL,
    job_title text NOT NULL,
    company_size text NOT NULL,
    country text NOT NULL,
    solution_interest text NOT NULL,
    status text DEFAULT 'new'::text,
    notes text,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: global_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.global_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    question_id uuid NOT NULL,
    user_id uuid NOT NULL,
    source_code text NOT NULL,
    language text NOT NULL,
    language_id integer,
    status text DEFAULT 'queued'::text NOT NULL,
    judge0_tokens text[],
    total_test_cases integer,
    passed_test_cases integer DEFAULT 0,
    execution_time numeric(10,4),
    memory_used numeric(10,2),
    compile_output text,
    stderr text,
    created_at timestamp without time zone DEFAULT now(),
    finished_at timestamp without time zone
);


--
-- Name: global_test_case_results; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.global_test_case_results (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    submission_id uuid NOT NULL,
    test_case_index integer NOT NULL,
    judge0_token text,
    stdin text,
    expected_output text,
    actual_output text,
    status text NOT NULL,
    execution_time numeric(10,4),
    memory_used numeric(10,2),
    message text
);


--
-- Name: org_invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.org_invites (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    org_id uuid NOT NULL,
    email text NOT NULL,
    token text NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    used boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT now(),
    role public.org_member_role DEFAULT 'super_admin'::public.org_member_role NOT NULL,
    department text,
    permissions jsonb DEFAULT '[]'::jsonb
);


--
-- Name: org_registration_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.org_registration_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    org_name text NOT NULL,
    org_type public.org_type NOT NULL,
    official_email text NOT NULL,
    contact_name text NOT NULL,
    contact_phone text NOT NULL,
    contact_designation text,
    city text NOT NULL,
    state text NOT NULL,
    country text DEFAULT 'India'::text NOT NULL,
    website text,
    logo_url text,
    id_proof_url text,
    agreed_to_terms boolean DEFAULT false NOT NULL,
    message text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    requested_by uuid,
    status public.org_request_status DEFAULT 'pending'::public.org_request_status,
    reviewed_by uuid,
    reviewed_at timestamp without time zone,
    rejection_reason text,
    created_at timestamp without time zone DEFAULT now(),
    invite_token text,
    invite_expires_at timestamp without time zone,
    invite_used boolean DEFAULT false
);


--
-- Name: organization_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_members (
    user_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    role public.org_member_role DEFAULT 'student'::public.org_member_role NOT NULL,
    is_active boolean DEFAULT true,
    joined_at timestamp without time zone DEFAULT now(),
    department text,
    is_substitute_admin boolean DEFAULT false NOT NULL
);


--
-- Name: organizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    org_type public.org_type NOT NULL,
    logo_url text,
    website text,
    contact_email text,
    db_connection_string text,
    restrict_domain boolean DEFAULT true,
    allowed_domains text[] DEFAULT '{}'::text[],
    is_active boolean DEFAULT true,
    is_approved boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT now(),
    plan public.org_plan_type DEFAULT 'free'::public.org_plan_type NOT NULL,
    max_members integer DEFAULT 5 NOT NULL,
    max_assessments integer DEFAULT 1 NOT NULL,
    plan_activated_at timestamp without time zone,
    plan_expires_at timestamp without time zone
);


--
-- Name: otp_verification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.otp_verification (
    id integer NOT NULL,
    email text NOT NULL,
    otp text NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    expires_at timestamp without time zone NOT NULL,
    is_used boolean DEFAULT false,
    attempt_count integer DEFAULT 0,
    locked_until timestamp without time zone
);


--
-- Name: otp_verification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.otp_verification_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: otp_verification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.otp_verification_id_seq OWNED BY public.otp_verification.id;


--
-- Name: proctoring_warnings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proctoring_warnings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    assessment_id uuid NOT NULL,
    student_id uuid NOT NULL,
    type text NOT NULL,
    message text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: question_code_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.question_code_details (
    question_id uuid NOT NULL,
    starter_code text,
    language text,
    expected_output text,
    test_cases jsonb DEFAULT '[]'::jsonb,
    hints text[] DEFAULT '{}'::text[],
    solution_code text
);


--
-- Name: question_descriptive_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.question_descriptive_details (
    question_id uuid NOT NULL,
    expected_answer text,
    word_limit integer,
    rubric text,
    eval_type text DEFAULT 'manual'::text,
    CONSTRAINT question_descriptive_details_eval_type_check CHECK ((eval_type = ANY (ARRAY['auto'::text, 'manual'::text, 'hybrid'::text])))
);


--
-- Name: question_mcq_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.question_mcq_details (
    question_id uuid NOT NULL,
    allow_multiple_correct boolean DEFAULT false,
    explanation text
);


--
-- Name: question_mcq_options; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.question_mcq_options (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    question_id uuid NOT NULL,
    option_text text NOT NULL,
    is_correct boolean DEFAULT false NOT NULL,
    display_order integer DEFAULT 0 NOT NULL
);


--
-- Name: questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    type public.question_type NOT NULL,
    subject_id uuid,
    topic text,
    difficulty public.difficulty_level NOT NULL,
    title text NOT NULL,
    description text,
    default_marks integer DEFAULT 1 NOT NULL,
    default_negative_marks numeric(5,2) DEFAULT 0,
    default_negative_type public.neg_marking_type DEFAULT 'none'::public.neg_marking_type,
    tags text[] DEFAULT '{}'::text[],
    is_reusable boolean DEFAULT true,
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: subjects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subjects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    display_name text NOT NULL,
    description text,
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: user_global_profile; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_global_profile (
    user_id uuid NOT NULL,
    username text NOT NULL,
    bio text,
    github_url text,
    linkedin_url text,
    rating integer DEFAULT 0,
    problems_solved integer DEFAULT 0,
    streak integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    name text,
    avatar_url text,
    password_hash text,
    is_platform_admin boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now(),
    last_login_at timestamp without time zone
);


--
-- Name: _global_migrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._global_migrations ALTER COLUMN id SET DEFAULT nextval('public._global_migrations_id_seq'::regclass);


--
-- Name: otp_verification id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.otp_verification ALTER COLUMN id SET DEFAULT nextval('public.otp_verification_id_seq'::regclass);


--
-- Name: mcq_questions mcq_questions_pkey; Type: CONSTRAINT; Schema: abc_college; Owner: -
--

ALTER TABLE ONLY abc_college.mcq_questions
    ADD CONSTRAINT mcq_questions_pkey PRIMARY KEY (id);


--
-- Name: theory_questions theory_questions_pkey; Type: CONSTRAINT; Schema: abc_college; Owner: -
--

ALTER TABLE ONLY abc_college.theory_questions
    ADD CONSTRAINT theory_questions_pkey PRIMARY KEY (id);


--
-- Name: mcq_questions mcq_questions_pkey; Type: CONSTRAINT; Schema: mvjce; Owner: -
--

ALTER TABLE ONLY mvjce.mcq_questions
    ADD CONSTRAINT mcq_questions_pkey PRIMARY KEY (id);


--
-- Name: theory_questions theory_questions_pkey; Type: CONSTRAINT; Schema: mvjce; Owner: -
--

ALTER TABLE ONLY mvjce.theory_questions
    ADD CONSTRAINT theory_questions_pkey PRIMARY KEY (id);


--
-- Name: _global_migrations _global_migrations_filename_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._global_migrations
    ADD CONSTRAINT _global_migrations_filename_key UNIQUE (filename);


--
-- Name: _global_migrations _global_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._global_migrations
    ADD CONSTRAINT _global_migrations_pkey PRIMARY KEY (id);


--
-- Name: assessment_code_drafts assessment_code_drafts_assessment_id_question_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_code_drafts
    ADD CONSTRAINT assessment_code_drafts_assessment_id_question_id_student_id_key UNIQUE (assessment_id, question_id, student_id);


--
-- Name: assessment_code_drafts assessment_code_drafts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_code_drafts
    ADD CONSTRAINT assessment_code_drafts_pkey PRIMARY KEY (id);


--
-- Name: assessment_heartbeats assessment_heartbeats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_heartbeats
    ADD CONSTRAINT assessment_heartbeats_pkey PRIMARY KEY (assessment_id, student_id);


--
-- Name: assessment_invitees assessment_invitees_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_invitees
    ADD CONSTRAINT assessment_invitees_pkey PRIMARY KEY (id);


--
-- Name: assessment_questions assessment_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_questions
    ADD CONSTRAINT assessment_questions_pkey PRIMARY KEY (id);


--
-- Name: assessment_results assessment_results_assessment_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_results
    ADD CONSTRAINT assessment_results_assessment_id_student_id_key UNIQUE (assessment_id, student_id);


--
-- Name: assessment_results assessment_results_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_results
    ADD CONSTRAINT assessment_results_pkey PRIMARY KEY (id);


--
-- Name: assessment_sections assessment_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_sections
    ADD CONSTRAINT assessment_sections_pkey PRIMARY KEY (id);


--
-- Name: assessment_submissions assessment_submissions_assessment_id_question_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_submissions
    ADD CONSTRAINT assessment_submissions_assessment_id_question_id_student_id_key UNIQUE (assessment_id, question_id, student_id);


--
-- Name: assessment_submissions assessment_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_submissions
    ADD CONSTRAINT assessment_submissions_pkey PRIMARY KEY (id);


--
-- Name: assessments assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_pkey PRIMARY KEY (id);


--
-- Name: coding_question_metadata coding_question_metadata_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coding_question_metadata
    ADD CONSTRAINT coding_question_metadata_pkey PRIMARY KEY (question_id);


--
-- Name: coding_questions coding_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coding_questions
    ADD CONSTRAINT coding_questions_pkey PRIMARY KEY (id);


--
-- Name: demo_requests demo_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.demo_requests
    ADD CONSTRAINT demo_requests_pkey PRIMARY KEY (id);


--
-- Name: global_submissions global_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.global_submissions
    ADD CONSTRAINT global_submissions_pkey PRIMARY KEY (id);


--
-- Name: global_test_case_results global_test_case_results_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.global_test_case_results
    ADD CONSTRAINT global_test_case_results_pkey PRIMARY KEY (id);


--
-- Name: org_invites org_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_invites
    ADD CONSTRAINT org_invites_pkey PRIMARY KEY (id);


--
-- Name: org_invites org_invites_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_invites
    ADD CONSTRAINT org_invites_token_key UNIQUE (token);


--
-- Name: org_registration_requests org_registration_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_registration_requests
    ADD CONSTRAINT org_registration_requests_pkey PRIMARY KEY (id);


--
-- Name: organization_members organization_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_pkey PRIMARY KEY (user_id, organization_id);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_slug_key UNIQUE (slug);


--
-- Name: otp_verification otp_verification_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.otp_verification
    ADD CONSTRAINT otp_verification_pkey PRIMARY KEY (id);


--
-- Name: proctoring_warnings proctoring_warnings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proctoring_warnings
    ADD CONSTRAINT proctoring_warnings_pkey PRIMARY KEY (id);


--
-- Name: question_code_details question_code_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_code_details
    ADD CONSTRAINT question_code_details_pkey PRIMARY KEY (question_id);


--
-- Name: question_descriptive_details question_descriptive_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_descriptive_details
    ADD CONSTRAINT question_descriptive_details_pkey PRIMARY KEY (question_id);


--
-- Name: question_mcq_details question_mcq_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_mcq_details
    ADD CONSTRAINT question_mcq_details_pkey PRIMARY KEY (question_id);


--
-- Name: question_mcq_options question_mcq_options_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_mcq_options
    ADD CONSTRAINT question_mcq_options_pkey PRIMARY KEY (id);


--
-- Name: questions questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT questions_pkey PRIMARY KEY (id);


--
-- Name: subjects subjects_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_name_key UNIQUE (name);


--
-- Name: subjects subjects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_pkey PRIMARY KEY (id);


--
-- Name: user_global_profile user_global_profile_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_global_profile
    ADD CONSTRAINT user_global_profile_pkey PRIMARY KEY (user_id);


--
-- Name: user_global_profile user_global_profile_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_global_profile
    ADD CONSTRAINT user_global_profile_username_key UNIQUE (username);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: idx_aq_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_aq_assessment ON public.assessment_questions USING btree (assessment_id);


--
-- Name: idx_aq_question; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_aq_question ON public.assessment_questions USING btree (question_id);


--
-- Name: idx_aq_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_aq_section ON public.assessment_questions USING btree (section_id);


--
-- Name: idx_assessments_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_active ON public.assessments USING btree (is_active);


--
-- Name: idx_assessments_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_status ON public.assessments USING btree (status);


--
-- Name: idx_assessments_subject; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_subject ON public.assessments USING btree (subject_id);


--
-- Name: idx_assessments_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_time ON public.assessments USING btree (start_time, end_time);


--
-- Name: idx_asub_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_asub_assessment ON public.assessment_submissions USING btree (assessment_id);


--
-- Name: idx_asub_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_asub_student ON public.assessment_submissions USING btree (student_id);


--
-- Name: idx_code_draft_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_code_draft_assessment ON public.assessment_code_drafts USING btree (assessment_id);


--
-- Name: idx_code_draft_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_code_draft_student ON public.assessment_code_drafts USING btree (student_id);


--
-- Name: idx_cq_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cq_active ON public.coding_questions USING btree (is_active);


--
-- Name: idx_cq_difficulty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cq_difficulty ON public.coding_questions USING btree (difficulty);


--
-- Name: idx_cq_meta_jsonb; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cq_meta_jsonb ON public.coding_question_metadata USING gin (metadata);


--
-- Name: idx_cq_subject; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cq_subject ON public.coding_questions USING btree (subject);


--
-- Name: idx_demo_requests_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_demo_requests_email ON public.demo_requests USING btree (email);


--
-- Name: idx_demo_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_demo_requests_status ON public.demo_requests USING btree (status);


--
-- Name: idx_global_profile_rating; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_global_profile_rating ON public.user_global_profile USING btree (rating DESC);


--
-- Name: idx_global_profile_username; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_global_profile_username ON public.user_global_profile USING btree (username);


--
-- Name: idx_global_subjects_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_global_subjects_active ON public.subjects USING btree (is_active);


--
-- Name: idx_global_subjects_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_global_subjects_name ON public.subjects USING btree (name);


--
-- Name: idx_gsub_question; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gsub_question ON public.global_submissions USING btree (question_id);


--
-- Name: idx_gsub_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gsub_user ON public.global_submissions USING btree (user_id);


--
-- Name: idx_gtcr_sub; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gtcr_sub ON public.global_test_case_results USING btree (submission_id);


--
-- Name: idx_heartbeat_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_heartbeat_assessment ON public.assessment_heartbeats USING btree (assessment_id);


--
-- Name: idx_heartbeat_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_heartbeat_student ON public.assessment_heartbeats USING btree (student_id);


--
-- Name: idx_invitees_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitees_assessment ON public.assessment_invitees USING btree (assessment_id);


--
-- Name: idx_invitees_assessment_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_invitees_assessment_email ON public.assessment_invitees USING btree (assessment_id, email) WHERE ((user_id IS NULL) AND (email IS NOT NULL));


--
-- Name: idx_invitees_assessment_user; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_invitees_assessment_user ON public.assessment_invitees USING btree (assessment_id, user_id) WHERE (user_id IS NOT NULL);


--
-- Name: idx_invitees_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitees_status ON public.assessment_invitees USING btree (status);


--
-- Name: idx_invitees_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitees_user ON public.assessment_invitees USING btree (user_id);


--
-- Name: idx_mcq_options_question; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcq_options_question ON public.question_mcq_options USING btree (question_id);


--
-- Name: idx_org_invites_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invites_email ON public.org_invites USING btree (email);


--
-- Name: idx_org_invites_org_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invites_org_id ON public.org_invites USING btree (org_id);


--
-- Name: idx_org_invites_token; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_invites_token ON public.org_invites USING btree (token);


--
-- Name: idx_org_members_org; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_org ON public.organization_members USING btree (organization_id);


--
-- Name: idx_org_members_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_role ON public.organization_members USING btree (organization_id, role);


--
-- Name: idx_org_members_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_user ON public.organization_members USING btree (user_id);


--
-- Name: idx_org_requests_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_requests_email ON public.org_registration_requests USING btree (official_email);


--
-- Name: idx_org_requests_invite_token; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_org_requests_invite_token ON public.org_registration_requests USING btree (invite_token) WHERE (invite_token IS NOT NULL);


--
-- Name: idx_org_requests_metadata; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_requests_metadata ON public.org_registration_requests USING gin (metadata);


--
-- Name: idx_org_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_requests_status ON public.org_registration_requests USING btree (status);


--
-- Name: idx_org_requests_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_requests_type ON public.org_registration_requests USING btree (org_type);


--
-- Name: idx_orgs_approved_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orgs_approved_active ON public.organizations USING btree (is_approved, is_active);


--
-- Name: idx_orgs_plan; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orgs_plan ON public.organizations USING btree (plan);


--
-- Name: idx_orgs_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orgs_slug ON public.organizations USING btree (slug);


--
-- Name: idx_otp_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_otp_email ON public.otp_verification USING btree (email);


--
-- Name: idx_otp_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_otp_expiry ON public.otp_verification USING btree (expires_at);


--
-- Name: idx_proctoring_assessment_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proctoring_assessment_student ON public.proctoring_warnings USING btree (assessment_id, student_id);


--
-- Name: idx_questions_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_active ON public.questions USING btree (is_active);


--
-- Name: idx_questions_difficulty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_difficulty ON public.questions USING btree (difficulty);


--
-- Name: idx_questions_reusable; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_reusable ON public.questions USING btree (is_reusable) WHERE (is_reusable = true);


--
-- Name: idx_questions_subject; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_subject ON public.questions USING btree (subject_id);


--
-- Name: idx_questions_tags; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_tags ON public.questions USING gin (tags);


--
-- Name: idx_questions_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_type ON public.questions USING btree (type);


--
-- Name: idx_results_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_results_assessment ON public.assessment_results USING btree (assessment_id);


--
-- Name: idx_results_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_results_student ON public.assessment_results USING btree (student_id);


--
-- Name: idx_sections_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sections_assessment ON public.assessment_sections USING btree (assessment_id);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_users_platform_admin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_platform_admin ON public.users USING btree (is_platform_admin) WHERE (is_platform_admin = true);


--
-- Name: idx_warnings_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_warnings_assessment ON public.proctoring_warnings USING btree (assessment_id);


--
-- Name: idx_warnings_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_warnings_student ON public.proctoring_warnings USING btree (student_id);


--
-- Name: users_email_lower_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_lower_idx ON public.users USING btree (lower(email));


--
-- Name: assessment_code_drafts assessment_code_drafts_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_code_drafts
    ADD CONSTRAINT assessment_code_drafts_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_code_drafts assessment_code_drafts_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_code_drafts
    ADD CONSTRAINT assessment_code_drafts_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: assessment_code_drafts assessment_code_drafts_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_code_drafts
    ADD CONSTRAINT assessment_code_drafts_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id);


--
-- Name: assessment_heartbeats assessment_heartbeats_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_heartbeats
    ADD CONSTRAINT assessment_heartbeats_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_heartbeats assessment_heartbeats_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_heartbeats
    ADD CONSTRAINT assessment_heartbeats_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id);


--
-- Name: assessment_invitees assessment_invitees_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_invitees
    ADD CONSTRAINT assessment_invitees_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_invitees assessment_invitees_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_invitees
    ADD CONSTRAINT assessment_invitees_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: assessment_questions assessment_questions_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_questions
    ADD CONSTRAINT assessment_questions_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_questions assessment_questions_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_questions
    ADD CONSTRAINT assessment_questions_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: assessment_questions assessment_questions_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_questions
    ADD CONSTRAINT assessment_questions_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.assessment_sections(id) ON DELETE SET NULL;


--
-- Name: assessment_results assessment_results_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_results
    ADD CONSTRAINT assessment_results_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_results assessment_results_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_results
    ADD CONSTRAINT assessment_results_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id);


--
-- Name: assessment_sections assessment_sections_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_sections
    ADD CONSTRAINT assessment_sections_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_submissions assessment_submissions_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_submissions
    ADD CONSTRAINT assessment_submissions_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: assessment_submissions assessment_submissions_graded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_submissions
    ADD CONSTRAINT assessment_submissions_graded_by_fkey FOREIGN KEY (graded_by) REFERENCES public.users(id);


--
-- Name: assessment_submissions assessment_submissions_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_submissions
    ADD CONSTRAINT assessment_submissions_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: assessment_submissions assessment_submissions_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_submissions
    ADD CONSTRAINT assessment_submissions_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id);


--
-- Name: assessments assessments_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: assessments assessments_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id);


--
-- Name: coding_question_metadata coding_question_metadata_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coding_question_metadata
    ADD CONSTRAINT coding_question_metadata_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.coding_questions(id) ON DELETE CASCADE;


--
-- Name: coding_questions coding_questions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coding_questions
    ADD CONSTRAINT coding_questions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: global_submissions global_submissions_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.global_submissions
    ADD CONSTRAINT global_submissions_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.coding_questions(id) ON DELETE CASCADE;


--
-- Name: global_submissions global_submissions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.global_submissions
    ADD CONSTRAINT global_submissions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: global_test_case_results global_test_case_results_submission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.global_test_case_results
    ADD CONSTRAINT global_test_case_results_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES public.global_submissions(id) ON DELETE CASCADE;


--
-- Name: org_invites org_invites_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_invites
    ADD CONSTRAINT org_invites_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: org_registration_requests org_registration_requests_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_registration_requests
    ADD CONSTRAINT org_registration_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.users(id);


--
-- Name: org_registration_requests org_registration_requests_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_registration_requests
    ADD CONSTRAINT org_registration_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.users(id);


--
-- Name: organization_members organization_members_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_members organization_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_members
    ADD CONSTRAINT organization_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: proctoring_warnings proctoring_warnings_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proctoring_warnings
    ADD CONSTRAINT proctoring_warnings_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(id) ON DELETE CASCADE;


--
-- Name: proctoring_warnings proctoring_warnings_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proctoring_warnings
    ADD CONSTRAINT proctoring_warnings_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.users(id);


--
-- Name: question_code_details question_code_details_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_code_details
    ADD CONSTRAINT question_code_details_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: question_descriptive_details question_descriptive_details_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_descriptive_details
    ADD CONSTRAINT question_descriptive_details_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: question_mcq_details question_mcq_details_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_mcq_details
    ADD CONSTRAINT question_mcq_details_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: question_mcq_options question_mcq_options_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_mcq_options
    ADD CONSTRAINT question_mcq_options_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: questions questions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT questions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: questions questions_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT questions_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id);


--
-- Name: subjects subjects_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: user_global_profile user_global_profile_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_global_profile
    ADD CONSTRAINT user_global_profile_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

