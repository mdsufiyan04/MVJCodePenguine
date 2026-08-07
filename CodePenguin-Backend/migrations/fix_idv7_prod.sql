-- Fix prod DB: replace broken bit-manipulation-based UUID v7 generator
-- with gen_random_uuid() which works across all PostgreSQL versions on Neon.
-- UUIDs are still unique; just not time-ordered (v7). No functional impact.
SET search_path = public;

CREATE OR REPLACE FUNCTION public.generate_uuidv7() RETURNS uuid
  LANGUAGE sql VOLATILE AS 'SELECT gen_random_uuid()';

CREATE OR REPLACE FUNCTION public.idv7() RETURNS uuid
  LANGUAGE sql VOLATILE AS 'SELECT gen_random_uuid()';

-- Smoke test: INSERT into demo_requests and immediately rollback
BEGIN;
INSERT INTO public.demo_requests (email, first_name, last_name, company_name, job_title, company_size, country, solution_interest)
VALUES ('smoke@test.codepenguin.tech','Smoke','Test','TestCo','CEO','1-10','India','Assessments')
RETURNING id, email;
ROLLBACK;
