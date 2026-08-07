-- 035_email_not_null.sql
-- Email-first invitee refactor — Part B
--
-- Run ONLY after backfill_invitee_emails.js has been executed successfully.
-- That script populates email for all existing rows that had user_id but no email.
--
-- Verify before running:
--   SELECT COUNT(*) FROM assessment_invitees WHERE email IS NULL;
--   → must return 0
--
-- Then run this migration (034 must already be applied).

ALTER TABLE assessment_invitees ALTER COLUMN email SET NOT NULL;
