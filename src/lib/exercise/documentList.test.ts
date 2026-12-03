import { PGlite } from "@electric-sql/pglite";
import { Prisma } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { listFilteredDocuments, readDocumentListFilters } from "./documentList";

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { $queryRaw: queryRaw } }));

it("sorts and filters the whole scope before paging and includes linked groups and microcycles", async () => {
  const db = new PGlite();
  queryRaw.mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = Prisma.sql(strings, ...values);
    return db.query(query.text, query.values).then(result => result.rows);
  });
  const club = crypto.randomUUID();
  const otherClub = crypto.randomUUID();
  const linked = crypto.randomUUID();
  const cycle = crypto.randomUUID();
  const standalone = crypto.randomUUID();
  const coachGroupDocument = crypto.randomUUID();
  const groupOwner = "coach-group:group";
  const insert = (id: string, clubId: string, owner: string, date: string, updated: string, session: object) =>
    db.query("INSERT INTO training_plan_documents VALUES ($1,$2,$3,'Plan',$4,1,$5)",
      [id, clubId, owner, updated, JSON.stringify({ session: { date, ...session } })]);
  const list = (params = {}, cursor: string | null = null, pageNumber?: number) =>
    listFilteredDocuments(club, "coach", readDocumentListFilters(new URLSearchParams({ sort: "date", ...params }))!, cursor, pageNumber);

  try {
    await db.exec(`
      CREATE TABLE training_plan_documents (id uuid PRIMARY KEY, club_id uuid, owner_id text, title text, updated_at timestamptz, revision int, content jsonb);
      CREATE TABLE training_session_documents (document_id uuid, club_id uuid, cycle_id uuid, group_key text);
      CREATE TABLE training_microcycles (id uuid, club_id uuid, content jsonb);
      CREATE TABLE training_microcycle_groups (cycle_id uuid, group_key text, group_name text);
    `);
    await insert(linked, club, "coach", "2026-10-12", "2026-11-13T23:00Z", { period: "Преходен", gameMoment: "Атака", group: "Стара група" });
    await insert(standalone, club, "coach", "2026-11-30", "2026-12-01", { period: " преходен ", gameMoment: "атака", microcycle: "10", group: "U19" });
    await insert(crypto.randomUUID(), club, "another coach", "2026-12-10", "2026-12-12", { period: "Личен" });
    await insert(crypto.randomUUID(), otherClub, "coach", "2026-12-10", "2026-12-12", { gameMoment: "Друг клуб" });
    await insert(coachGroupDocument, club, groupOwner, "2026-12-12", "2026-12-12", { period: "План на група" });
    await insert(crypto.randomUUID(), club, "legacy:" + groupOwner, "2026-12-13", "2026-12-13", { period: "Стар план на група" });
    await db.query("INSERT INTO training_microcycles VALUES ($1,$2,$3)", [cycle, club, '{"number":"3"}']);
    await db.query("INSERT INTO training_microcycle_groups VALUES ($1,'custom:a','U12')", [cycle]);
    await db.query("INSERT INTO training_session_documents VALUES ($1,$2,$3,'custom:a')", [linked, club, cycle]);
    for (let day = 1; day <= 40; day++) {
      const date = new Date(Date.UTC(2026, 10, 30 - day)).toISOString().slice(0, 10);
      await insert(crypto.randomUUID(), club, "coach", date, "2026-10-01", {});
    }

    const first = await list();
    expect(first.rows).toHaveLength(26);
    expect(first.rows[0].id).toBe(standalone);
    expect(first.facets?.period).toEqual([{ value: "преходен", label: expect.any(String) }]);
    expect(first.facets?.gameMoment).toHaveLength(1);
    expect(first.facets?.microcycle.map(option => option.value)).toEqual(["3", "10"]);
    expect(first.facets?.group.map(option => option.value)).toEqual(["u12", "u19"]);
    const remaining = await list({}, first.rows[24].id);
    expect(remaining.rows).toHaveLength(17);
    expect(remaining.rows[0].id).toBe(first.rows[25].id);
    expect(remaining.rows.at(-1)?.id).toBe(linked);

    const expectedOrder = [...first.rows.slice(0, 25), ...remaining.rows].map(row => row.id);
    for (const pageNumber of [1, 2, 3]) {
      const page = await list({}, null, pageNumber);
      expect(page.pagination).toEqual({ pageNumber, totalPages: 3 });
      expect(page.rows.map(row => row.id)).toEqual(expectedOrder.slice((pageNumber - 1) * 20, pageNumber * 20));
      expect(page.facets).toEqual(pageNumber === 1 ? first.facets : undefined);
      expect(page.documentCount).toBe(pageNumber === 1 ? 42 : undefined);
    }
    expect((await list({}, null, 4)).pagination).toEqual({ pageNumber: 3, totalPages: 3 });
    const filteredPage = await list({ group: "u12" }, null, 3);
    expect(filteredPage.pagination).toEqual({ pageNumber: 1, totalPages: 1 });
    expect(filteredPage.rows.map(row => row.id)).toEqual([linked]);
    const emptyPage = await list({ group: "Стара група" }, null, 1);
    expect(emptyPage.pagination).toEqual({ pageNumber: 1, totalPages: 1 });
    expect(emptyPage.rows).toEqual([]);
    expect(emptyPage.documentCount).toBe(42);
    expect((await list({ sort: "date-asc" }, null, 1)).rows.map(row => row.id)).toEqual(expectedOrder.slice().reverse().slice(0, 20));

    const filters = readDocumentListFilters(new URLSearchParams({ sort: "date" }))!;
    const clubPage = await listFilteredDocuments(club, { not: { contains: "coach-group:" } }, filters, null, 1);
    expect(clubPage.documentCount).toBe(43);
    expect(clubPage.rows.every(row => !row.ownerId.includes("coach-group:"))).toBe(true);
    expect(clubPage.facets?.period.map(option => option.value)).toEqual(["личен", "преходен"]);
    const groupPage = await listFilteredDocuments(club, groupOwner, filters, null, 1);
    expect(groupPage.documentCount).toBe(1);
    expect(groupPage.rows.map(row => row.id)).toEqual([coachGroupDocument]);
    const emptyScope = await listFilteredDocuments(club, { in: [] }, filters, null, 1);
    expect(emptyScope.documentCount).toBe(0);
    expect(emptyScope.rows).toEqual([]);

    const result = await list({ period: "ПРЕХОДЕН", gameMoment: "атака", group: "u12", microcycle: "3" });
    expect(result.rows.map(row => row.id)).toEqual([linked]);
    expect((await list({ group: "Стара група" })).rows).toEqual([]);
    expect((await list({ sort: "date-asc" })).rows[0].id).toBe(linked);
    expect(readDocumentListFilters(new URLSearchParams({ sort: "updated" }))).toBeNull();
  } finally {
    await db.close();
  }
});
