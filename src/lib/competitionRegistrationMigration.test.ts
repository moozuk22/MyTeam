import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
it("preserves existing matches and enforces capacity, duplicate signup and deletion constraints", async () => {
  const db = new PGlite();
  const match = "10000000-0000-4000-8000-000000000001", player = "10000000-0000-4000-8000-000000000002";
  try {
    await db.exec(`CREATE TABLE club_matches (id UUID PRIMARY KEY, event_type TEXT NOT NULL DEFAULT 'match'); CREATE TABLE players (id UUID PRIMARY KEY); INSERT INTO club_matches (id) VALUES ('${match}'); INSERT INTO players VALUES ('${player}');`);
    await db.exec(await readFile(new URL("../../prisma/migrations/20261204120000_competition_registrations/migration.sql", import.meta.url), "utf8"));
    expect((await db.query("SELECT max_spots FROM club_matches")).rows).toEqual([{ max_spots: null }]);
    await expect(db.exec("UPDATE club_matches SET max_spots = 1")).rejects.toThrow();
    await db.exec("UPDATE club_matches SET event_type = 'competition', max_spots = 1");
    await expect(db.exec("UPDATE club_matches SET max_spots = 0")).rejects.toThrow();
    await db.exec(`INSERT INTO club_match_registrations (match_id, player_id) VALUES ('${match}', '${player}')`);
    await expect(db.exec(`INSERT INTO club_match_registrations (match_id, player_id) VALUES ('${match}', '${player}')`)).rejects.toThrow();
    await db.exec("DELETE FROM players");
    expect((await db.query("SELECT * FROM club_match_registrations")).rows).toEqual([]);
    await db.exec(`INSERT INTO players VALUES ('${player}'); INSERT INTO club_match_registrations (match_id, player_id) VALUES ('${match}', '${player}'); DELETE FROM club_matches;`);
    expect((await db.query("SELECT * FROM club_match_registrations")).rows).toEqual([]);
  } finally { await db.close(); }
}, 30000);
