-- 20260523000000_add_custom_group_id_to_club_match changes "club_matches", but
-- 20260608120000_add_club_matches creates that table later. On a new, empty database this
-- file makes a temporary empty table, so 20260523000000 can run.
-- 20260608115959_remove_temporary_club_matches removes the table again before 20260608120000.
-- On a database that already has "club_matches" (for example production), this file changes nothing.
DO $$
BEGIN
  IF to_regclass('public.club_matches') IS NULL THEN
    CREATE TABLE "club_matches" ("id" UUID NOT NULL, CONSTRAINT "club_matches_pkey" PRIMARY KEY ("id"));
    COMMENT ON TABLE "club_matches" IS 'temporary: 20260522235959_add_temporary_club_matches_for_new_databases';
  END IF;
END $$;
