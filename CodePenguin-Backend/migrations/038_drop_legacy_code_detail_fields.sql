-- =============================================
-- CodePenguin — Migration 038: Drop legacy scalar fields from question_code_details
-- Run against: GLOBAL DB (and any org DB that has this table)
-- =============================================
-- starter_code → superseded by language_templates[lang].body
-- language     → superseded by jsonb_object_keys(language_templates)
-- solution_code → superseded by solution_code_per_lang
-- =============================================

ALTER TABLE question_code_details DROP COLUMN IF EXISTS starter_code;
ALTER TABLE question_code_details DROP COLUMN IF EXISTS language;
ALTER TABLE question_code_details DROP COLUMN IF EXISTS solution_code;

-- Confirm final shape
SELECT column_name, data_type
FROM   information_schema.columns
WHERE  table_name = 'question_code_details'
ORDER  BY ordinal_position;
