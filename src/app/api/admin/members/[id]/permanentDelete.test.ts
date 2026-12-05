import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

const m = vi.hoisted(() => ({
  session: vi.fn(), player: vi.fn(), lock: vi.fn(), deleteCards: vi.fn(), deletePlayer: vi.fn(),
  trainingRows: vi.fn(), matchRows: vi.fn(), payments: vi.fn(), iris: vi.fn(), waivers: vi.fn(),
  matchSignups: vi.fn(), limitedSignups: vi.fn(), discounts: vi.fn(), optOuts: vi.fn(), transaction: vi.fn(),
  db: undefined as unknown,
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
  m.db = db;
  return { prisma: { ...db, $transaction: (...args: unknown[]) => m.transaction(...args) }, withPrismaPoolRetry: (fn: () => unknown) => fn() };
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
  m.lock.mockResolvedValue([{ id: "player", is_active: false, club_id: "club", remaining_training_credits: 0, last_payment_date: null }]);
  m.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(m.db));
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
  // The history is checked again after the row locks, so a decision saved before them counts.
  const lastLock = Math.max(...m.lock.mock.invocationCallOrder);
  for (const count of [m.trainingRows, m.matchRows]) expect(lastLock).toBeLessThan(Math.max(...count.mock.invocationCallOrder));
});

it("stops before it locks the attendance rows when the player already has history", async () => {
  m.payments.mockResolvedValue(3);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect(m.lock).toHaveBeenCalledTimes(1);
});

it("refuses to delete an active player", async () => {
  m.lock.mockResolvedValue([{ id: "player", is_active: true }]);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).code).toBe("active");
  expect(m.deletePlayer).not.toHaveBeenCalled();
});

it("waits for locks longer than the default and returns 409 when the wait ends", async () => {
  await PATCH(request(), context);
  expect(m.transaction).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ timeout: 20000 }));
  m.transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("timeout", { code: "P2028", clientVersion: "test" }));
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).error).toContain("Опитайте отново");
});

it("does not count a future 'not coming' row without a reason or a saved decision", async () => {
  // Limited competitions write present=false on every roster row, also for players who never registered.
  // A saved absence always has a reason, so present=false alone is not a decision.
  await PATCH(request(), context);
  expect(m.matchRows.mock.calls[0][0].where.OR).not.toContainEqual({ present: false });
});

it.each([
  ["a deadlock in a lock query", () => new Prisma.PrismaClientKnownRequestError("raw", { code: "P2010", clientVersion: "test", meta: { code: "40P01" } })],
  ["a serialization failure in a lock query", () => new Prisma.PrismaClientKnownRequestError("raw", { code: "P2010", clientVersion: "test", meta: { code: "40001" } })],
  ["a write conflict or deadlock in a write", () => new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2034", clientVersion: "test" })],
])("returns 409 with a retry message for %s", async (_name, error) => {
  m.lock.mockRejectedValueOnce(error());
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).error).toContain("Опитайте отново");
  expect(m.deletePlayer).not.toHaveBeenCalled();
});

it("marks the history refusal, so a client can tell it from a retry conflict", async () => {
  m.payments.mockResolvedValue(1);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).code).toBe("history");
});

it("returns 404 when another request deleted the player first", async () => {
  m.lock.mockResolvedValueOnce([]);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(404);
  expect((await response.json()).code).toBe("missing");
  expect(m.deletePlayer).not.toHaveBeenCalled();
});

it("does not hide a transaction that could not start: it is logged as a 500", async () => {
  m.transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Transaction API error: Unable to start a transaction in the given time.", { code: "P2028", clientVersion: "test" }));
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await PATCH(request(), context);
  expect(response.status).toBe(500);
  expect(logged).toHaveBeenCalled();
  logged.mockRestore();
});

it("does not count the default row of a future limited training as a saved reason", async () => {
  // A training limit writes reasonCode "limited_event" on every roster row, also for players who did not sign up.
  // A real sign-up is a limitedTrainingRegistration row, which the check counts on its own.
  await PATCH(request(), context);
  const or = m.trainingRows.mock.calls[0][0].where.OR;
  expect(or).not.toContainEqual({ reasonCode: { not: null } });
  expect(or).toContainEqual({ reasonCode: { not: null, notIn: ["limited_event"] } });
});

it("counts only opt-outs that are dated today or earlier or that the player or a coach saved", async () => {
  // A limited training ("limited_event") and a check-in training (no reason) write default opt-outs
  // for every player in scope. A saved opt-out always has injury, sick or other.
  await PATCH(request(), context);
  const where = m.optOuts.mock.calls[0][0].where;
  expect(where.playerId).toBe("player");
  expect(where.OR).toEqual(expect.arrayContaining([
    { reasonCode: { not: null, notIn: ["limited_event"] } },
    { reasonText: { not: null } },
    { trainingDate: { lte: expect.any(Date) } },
  ]));
  expect(where.OR).toHaveLength(3);
});

it("checks the club access again on the locked player", async () => {
  // The player moved to another club after the first read.
  m.session.mockResolvedValue({ roles: ["coach"], defaultClubId: "club" });
  m.lock.mockResolvedValueOnce([{ id: "player", is_active: false, club_id: "other" }]);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(403);
  expect(m.deletePlayer).not.toHaveBeenCalled();
});

it("locks the opt-out rows first, in the order that attendance saves use", async () => {
  // A save can change a default opt-out into a saved one without touching the player row.
  // The saves write the opt-out before the training row, so the delete locks them in that order.
  await PATCH(request(), context);
  const sql = m.lock.mock.calls.map(([strings]) => (strings as string[]).join("?").replace(/\s+/g, " "));
  const optOuts = sql.findIndex((text) => /FROM training_opt_outs WHERE player_id = \?::uuid .*FOR UPDATE/.test(text));
  const trainings = sql.findIndex((text) => /FROM training_session_players/.test(text));
  expect(optOuts).toBeGreaterThan(0);
  expect(optOuts).toBeLessThan(trainings);
  expect(Math.max(...m.lock.mock.invocationCallOrder)).toBeLessThan(Math.max(...m.optOuts.mock.invocationCallOrder));
});

it.each([
  ["unused training credits", { remaining_training_credits: 5, last_payment_date: null }],
  ["a last payment date", { remaining_training_credits: 0, last_payment_date: new Date("2024-01-05") }],
])("refuses to delete a player with %s on the player row", async (_name, row) => {
  m.lock.mockResolvedValueOnce([{ id: "player", is_active: false, club_id: "club", ...row }]);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).code).toBe("history");
  expect(m.deletePlayer).not.toHaveBeenCalled();
});

it("marks a player that does not exist before the delete starts", async () => {
  m.player.mockResolvedValueOnce(null);
  const response = await PATCH(request(), context);
  expect(response.status).toBe(404);
  expect((await response.json()).code).toBe("missing");
});
