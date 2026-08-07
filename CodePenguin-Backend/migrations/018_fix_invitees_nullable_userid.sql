-- 018_fix_invitees_nullable_userid.sql
-- Make user_id nullable in assessment_invitees so email-only invites work.
-- Also drops the composite PK and adds partial unique indexes + a surrogate UUID PK.

DO $$
BEGIN
    -- 1. Drop the existing composite primary key (assessment_id, user_id)
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_name = 'assessment_invitees'
          AND constraint_type = 'PRIMARY KEY'
          AND constraint_name = 'assessment_invitees_pkey'
    ) THEN
        ALTER TABLE assessment_invitees DROP CONSTRAINT assessment_invitees_pkey;
    END IF;

    -- 2. Make user_id nullable
    ALTER TABLE assessment_invitees ALTER COLUMN user_id DROP NOT NULL;

    -- 3. Add surrogate UUID primary key (if it doesn't exist yet)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'assessment_invitees' AND column_name = 'id'
    ) THEN
        ALTER TABLE assessment_invitees
        ADD COLUMN id UUID DEFAULT gen_random_uuid() PRIMARY KEY;
    END IF;

    -- 4. Unique index for user_id invites (only when user_id is not null)
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes WHERE indexname = 'idx_invitees_assessment_user'
    ) THEN
        CREATE UNIQUE INDEX idx_invitees_assessment_user
        ON assessment_invitees(assessment_id, user_id)
        WHERE user_id IS NOT NULL;
    END IF;

    -- 5. Unique index for email-only invites (only when user_id is null)
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes WHERE indexname = 'idx_invitees_assessment_email'
    ) THEN
        CREATE UNIQUE INDEX idx_invitees_assessment_email
        ON assessment_invitees(assessment_id, email)
        WHERE user_id IS NULL AND email IS NOT NULL;
    END IF;

END $$;
