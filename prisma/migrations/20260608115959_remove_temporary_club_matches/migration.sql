-- Remove the temporary "club_matches" table from 20260522235959_add_temporary_club_matches_for_new_databases,
-- so 20260608120000_add_club_matches can create the real table.
-- The table is removed only when it has the temporary comment and contains no rows.
-- On a database with the real "club_matches" table (for example production), this file changes nothing.
DO $$
BEGIN
  IF to_regclass('public.club_matches') IS NOT NULL
    AND obj_description('public.club_matches'::regclass, 'pg_class') = 'temporary: 20260522235959_add_temporary_club_matches_for_new_databases'
    AND NOT EXISTS (SELECT 1 FROM "club_matches")
  THEN
    DROP TABLE "club_matches";
  END IF;
END $$;
