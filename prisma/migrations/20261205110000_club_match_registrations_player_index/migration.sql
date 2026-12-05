-- The permanent player delete counts these rows by player while it holds the player lock.
CREATE INDEX "club_match_registrations_player_id_idx" ON "club_match_registrations"("player_id");
