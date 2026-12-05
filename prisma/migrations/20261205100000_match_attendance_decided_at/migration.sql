-- Marks a match attendance decision that a player or coach saved, so a saved "present"
-- differs from a default roster row with the same values. Existing rows stay NULL.
ALTER TABLE "club_match_players" ADD COLUMN "decided_at" TIMESTAMPTZ(6);
