import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

const migration = (name: string) => readFile(new URL(`../../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8");

it("blocks a coach group delete with training groups, but still deletes a whole club", async () => {
  const db = new PGlite();
  const club = "10000000-0000-4000-8000-000000000001";
  const usedCoachGroup = "10000000-0000-4000-8000-000000000002";
  const emptyCoachGroup = "10000000-0000-4000-8000-000000000003";
  const trainingGroup = "10000000-0000-4000-8000-000000000004";
  try {
    await db.exec(`
      CREATE TABLE clubs (id UUID PRIMARY KEY);
      CREATE TABLE coach_groups (id UUID PRIMARY KEY, club_id UUID NOT NULL REFERENCES clubs(id) ON DELETE CASCADE);
      CREATE TABLE club_custom_training_groups (id UUID PRIMARY KEY, club_id UUID NOT NULL REFERENCES clubs(id) ON DELETE CASCADE);
    `);
    await db.exec(await migration("20260503050000_add_custom_training_group_coach_scope"));
    await db.exec(await migration("20261205090000_protect_training_group_history"));
    await db.exec(`
      INSERT INTO clubs VALUES ('${club}');
      INSERT INTO coach_groups VALUES ('${usedCoachGroup}', '${club}'), ('${emptyCoachGroup}', '${club}');
      INSERT INTO club_custom_training_groups (id, club_id, coach_group_id) VALUES ('${trainingGroup}', '${club}', '${usedCoachGroup}');
    `);

    await expect(db.exec(`DELETE FROM coach_groups WHERE id = '${usedCoachGroup}'`)).rejects.toThrow();
    expect((await db.query("SELECT id FROM club_custom_training_groups")).rows).toEqual([{ id: trainingGroup }]);

    await db.exec(`DELETE FROM coach_groups WHERE id = '${emptyCoachGroup}'`);
    expect((await db.query("SELECT id FROM coach_groups")).rows).toEqual([{ id: usedCoachGroup }]);

    await db.exec(`UPDATE club_custom_training_groups SET coach_group_id = NULL`);
    await db.exec(`UPDATE club_custom_training_groups SET coach_group_id = '${usedCoachGroup}'`);

    await db.exec(`DELETE FROM clubs WHERE id = '${club}'`);
    expect((await db.query("SELECT id FROM coach_groups")).rows).toEqual([]);
    expect((await db.query("SELECT id FROM club_custom_training_groups")).rows).toEqual([]);
  } finally { await db.close(); }
}, 30000);
