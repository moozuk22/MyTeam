import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const m = vi.hoisted(() => ({
  session: vi.fn(), player: vi.fn(), lock: vi.fn(), deleteCards: vi.fn(), deletePlayer: vi.fn(),
  trainingRows: vi.fn(), matchRows: vi.fn(), payments: vi.fn(), iris: vi.fn(), waivers: vi.fn(),
  matchSignups: vi.fn(), limitedSignups: vi.fn(), discounts: vi.fn(), optOuts: vi.fn(),
}));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: m.session }));
vi.mock("@/lib/memberEvents", () => ({ publishMemberUpdated: vi.fn() }));
vi.mock("@/lib/competitionRegistration", () => ({ reconcilePausedCompetitions: vi.fn(), notifyCompetitionMembers: vi.fn() }));
vi.mock("@/lib/db", () => {
  const db = {
    $queryRaw: m.lock,
    player: { findUnique: m.player, delete: m.deletePlayer },
    card: { deleteMany: m.deleteCards },
    trainingSessionPlayer: { count: m.trainingRows },
    clubMatchPlayer: { count: m.matchRows },
    paymentLog: { count: m.payments },
    irisPayment: { count: m.iris },
    paymentWaiver: { count: m.waivers },
    clubMatchRegistration: { count: m.matchSignups },
    limitedTrainingRegistration: { count: m.limitedSignups },
    partnerDiscountUsage: { count: m.discounts },
    trainingOptOut: { count: m.optOuts },
  };
  return { prisma: { ...db, $transaction: async (fn: (tx: unknown) => unknown) => fn(db) }, withPrismaPoolRetry: (fn: () => unknown) => fn() };
});
import { PATCH } from "./route";

const context = { params: Promise.resolve({ id: "player" }) };
const request = () => new NextRequest("http://localhost/api/admin/members/player", {
  method: "PATCH",
  headers: { cookie: "admin_session=test", "Content-Type": "application/json" },
  body: JSON.stringify({ action: "delete_permanently" }),
});

beforeEach(() => {
  vi.resetAllMocks();
  m.session.mockResolvedValue({ roles: ["admin"] });
  m.player.mockResolvedValue({ id: "player", clubId: "club" });
  for (const count of [m.trainingRows, m.matchRows, m.payments, m.iris, m.waivers, m.matchSignups, m.limitedSignups, m.discounts, m.optOuts]) count.mockResolvedValue(0);
});

it("deletes a player without history", async () => {
  const response = await PATCH(request(), context);
  expect(response.status).toBe(200);
  expect(m.deleteCards).toHaveBeenCalledWith({ where: { playerId: "player" } });
  expect(m.deletePlayer).toHaveBeenCalledWith({ where: { id: "player" } });
});

it.each([
  ["training attendance", () => m.trainingRows],
  ["match attendance", () => m.matchRows],
  ["payment logs", () => m.payments],
  ["IRIS payments", () => m.iris],
  ["payment waivers", () => m.waivers],
  ["competition registrations", () => m.matchSignups],
  ["limited-training registrations", () => m.limitedSignups],
  ["partner discount usage", () => m.discounts],
  ["training opt-outs", () => m.optOuts],
])("refuses to delete a player with %s and keeps the data", async (_name, counter) => {
  counter().mockResolvedValue(1);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).error).toContain("история");
  expect(m.deleteCards).not.toHaveBeenCalled();
  expect(m.deletePlayer).not.toHaveBeenCalled();
});

it("counts only trainings that started or have a saved decision", async () => {
  await PATCH(request(), context);
  const where = m.trainingRows.mock.calls[0][0].where;
  expect(where.playerId).toBe("player");
  expect(where.OR).toEqual(expect.arrayContaining([
    { attendanceRecorded: true },
    { creditChargedAt: { not: null } },
    { trainingSession: { trainingDate: { lte: expect.any(Date) } } },
  ]));
});

it("counts a saved decision for a future match, also a saved 'present', like one for a future training", async () => {
  await PATCH(request(), context);
  const where = m.matchRows.mock.calls[0][0].where;
  expect(where.OR).toEqual(expect.arrayContaining([
    { present: false },
    { decidedAt: { not: null } },
    { reasonCode: { not: null } },
    { reasonText: { not: null } },
    { match: { matchDate: { lte: expect.any(String) } } },
  ]));
});

it("locks the player row before it checks the history", async () => {
  await PATCH(request(), context);
  expect(m.lock).toHaveBeenCalled();
  expect(m.lock.mock.invocationCallOrder[0]).toBeLessThan(m.trainingRows.mock.invocationCallOrder[0]);
});

it("locks the player, then the player's attendance rows, before it checks the history", async () => {
  // A coach can save a decision on an existing roster row without touching the player row,
  // so the delete must also lock these rows. Otherwise the saved decision loses its player.
  await PATCH(request(), context);
  const sql = m.lock.mock.calls.map(([strings]) => (strings as string[]).join("?").replace(/\s+/g, " "));
  expect(sql).toEqual(expect.arrayContaining([
    expect.stringMatching(/FROM training_session_players WHERE player_id = \?::uuid .*FOR UPDATE/),
    expect.stringMatching(/FROM club_match_players WHERE player_id = \?::uuid .*FOR UPDATE/),
    expect.stringMatching(/FROM players WHERE id = \?::uuid FOR UPDATE/),
  ]));
  // The player lock comes first: after it, no new attendance row for the player can be inserted
  // (an insert needs a key-share lock on the player), so the row locks below see every row.
  expect(sql[0]).toMatch(/FROM players WHERE id = \?::uuid FOR UPDATE/);
  const lastLock = Math.max(...m.lock.mock.invocationCallOrder);
  for (const count of [m.trainingRows, m.matchRows]) expect(lastLock).toBeLessThan(count.mock.invocationCallOrder[0]);
});
