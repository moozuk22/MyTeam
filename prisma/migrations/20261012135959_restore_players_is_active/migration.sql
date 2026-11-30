-- "players"."is_active" was added outside the migrations. 20261012140000_multiple_coach_trainings needs it.
-- On a database that already has the column (for example production), this file changes nothing.
ALTER TABLE "players" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;
