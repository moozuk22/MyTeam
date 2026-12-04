ALTER TABLE "club_matches" ADD COLUMN "max_spots" INTEGER;
ALTER TABLE "club_matches" ADD CONSTRAINT "club_matches_max_spots_check" CHECK (max_spots IS NULL OR (max_spots BETWEEN 1 AND 200 AND event_type = 'competition'));
CREATE TABLE "club_match_registrations" (
  "id" BIGSERIAL PRIMARY KEY,
  "match_id" UUID NOT NULL REFERENCES "club_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "player_id" UUID NOT NULL REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "club_match_registrations_match_id_player_id_key" ON "club_match_registrations"("match_id", "player_id");
CREATE INDEX "club_match_registrations_match_id_id_idx" ON "club_match_registrations"("match_id", "id");
