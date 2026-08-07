-- =============================================
-- CodePenguin — Add questions_per_student to assessments
-- Run against: each org's dedicated Neon project DB
-- =============================================

-- Pool-based random assignment:
-- NULL = student gets all questions (default, backward compatible)
-- N   = student gets N randomly selected questions from the pool
--       (deterministic per student via seeded shuffle on student UUID)

ALTER TABLE assessments
  ADD COLUMN IF NOT EXISTS questions_per_student INT DEFAULT NULL;
