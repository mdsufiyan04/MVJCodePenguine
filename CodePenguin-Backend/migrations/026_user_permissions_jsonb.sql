-- 026_user_permissions_jsonb.sql
--
-- Replaces the per-row user_permission_overrides (user_id + permission_id + granted)
-- with a simpler single-row-per-user JSONB array approach.
-- Migrates any existing rows into the new column, then removes the old FK.

-- 1. Add new column
ALTER TABLE user_permission_overrides
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Migrate existing rows: group granted permission names into the array per user
UPDATE user_permission_overrides upo
SET permissions = (
  SELECT COALESCE(jsonb_agg(p.name), '[]'::jsonb)
  FROM user_permission_overrides upo2
  JOIN permissions p ON p.id = upo2.permission_id
  WHERE upo2.user_id = upo.user_id AND upo2.granted = true
)
WHERE permission_id IS NOT NULL;

-- 3. Make user_id the unique key (one row per user)
--    Drop old unique constraint on (user_id, permission_id) first
ALTER TABLE user_permission_overrides
  DROP CONSTRAINT IF EXISTS user_permission_overrides_user_id_permission_id_key;

-- 4. Add unique constraint on user_id alone
ALTER TABLE user_permission_overrides
  ADD CONSTRAINT upo_user_unique UNIQUE (user_id);

-- 5. Make permission_id nullable (we no longer require it)
ALTER TABLE user_permission_overrides
  ALTER COLUMN permission_id DROP NOT NULL;
