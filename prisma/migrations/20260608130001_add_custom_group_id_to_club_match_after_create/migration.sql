-- On a new database, 20260523000000_add_custom_group_id_to_club_match changed only a temporary table.
-- This file adds the same column, index, and foreign key when they are missing.
-- On a database that already has them (for example production), this file changes nothing.
ALTER TABLE "club_matches" ADD COLUMN IF NOT EXISTS "custom_group_id" UUID;

CREATE INDEX IF NOT EXISTS "club_matches_custom_group_id_idx" ON "club_matches"("custom_group_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'club_matches_custom_group_id_fkey') THEN
    ALTER TABLE "club_matches" ADD CONSTRAINT "club_matches_custom_group_id_fkey" FOREIGN KEY ("custom_group_id") REFERENCES "club_custom_training_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
