import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ transaction: vi.fn(), match: vi.fn(), matches: vi.fn(), player: vi.fn(), players: vi.fn(), list: vi.fn(), create: vi.fn(), remove: vi.fn(), attendance: vi.fn(), attendanceMany: vi.fn(), attendanceCreate: vi.fn(), lock: vi.fn(), push: vi.fn(), adminPush: vi.fn(), history: vi.fn(), event: vi.fn() }));
vi.mock("@/lib/db", () => {
  const db = { $queryRaw: m.lock, clubMatch: { findFirst: m.match, findMany: m.matches }, player: { findFirst: m.player, findMany: m.players }, clubMatchRegistration: { findMany: m.list, create: m.create, deleteMany: m.remove }, clubMatchPlayer: { upsert: m.attendance, updateMany: m.attendanceMany, createMany: m.attendanceCreate } };
  return { prisma: { ...db, $transaction: async (fn: (tx: unknown) => unknown) => m.transaction(fn, db) } };
});
vi.mock("@/lib/push/service", () => ({ sendPushToMember: m.push }));
vi.mock("@/lib/push/adminService", () => ({ sendPushToClubAdmins: m.adminPush }));
vi.mock("@/lib/push/adminHistory", () => ({ saveAdminNotificationHistory: m.history }));
vi.mock("@/lib/memberEvents", () => ({ publishMemberUpdated: m.event }));
vi.mock("@/lib/trainingAttendanceEvents", () => ({ publishTrainingAttendanceUpdated: vi.fn() }));
import { changeCompetitionRegistration, reconcilePausedCompetitions, reconcileCompetition, registrationState, validCompetitionLimit } from "./competitionRegistration";
import { prisma } from "./db";
const match = { id: "match", clubId: "club", eventType: "competition", maxSpots: 1, matchDate: "2099-12-01", matchTime: "12:00", customGroupId: "group", teamGroups: [], customGroup: { coachGroupId: "coach" } };
const input = { clubId: "club", matchId: "match", playerId: "a", register: true };
let queue: string[];
beforeEach(() => {
  vi.resetAllMocks(); queue = [];
  let pending = Promise.resolve();
  m.transaction.mockImplementation((fn, db) => {
    const result = pending.then(() => fn(db));
    pending = result.then(() => undefined, () => undefined);
    return result;
  });
  m.match.mockResolvedValue(match); m.player.mockResolvedValue({ id: "a", fullName: "Иван" });
  m.players.mockResolvedValue([{ id: "a", cards: [{ cardCode: "A" }] }, { id: "b", cards: [{ cardCode: "B" }] }]);
  m.list.mockImplementation(async () => queue.map((playerId) => ({ playerId })));
  m.create.mockImplementation(async ({ data }) => { queue.push(data.playerId); });
  m.remove.mockImplementation(async ({ where }) => { if (typeof where.playerId === "string") queue = queue.filter((id) => id !== where.playerId); else if (where.playerId?.notIn) queue = queue.filter((id) => where.playerId.notIn.includes(id)); });
});
describe("competition reservations", () => {
  it("confirms the first signup, makes duplicate requests idempotent and scopes the player", async () => {
    expect(await changeCompetitionRegistration(input)).toMatchObject({ isConfirmed: true, spotsRemaining: 0 });
    await changeCompetitionRegistration(input);
    expect(queue).toEqual(["a"]); expect(m.history).toHaveBeenCalledTimes(1);
    expect(m.player.mock.calls[0][0].where).toMatchObject({ clubId: "club", customTrainingGroups: { some: { groupId: "group" } } });
    expect(m.lock.mock.invocationCallOrder[0]).toBeLessThan(m.list.mock.invocationCallOrder[0]);
  });
  it("serializes concurrent duplicate signups and cancellation retries", async () => {
    await Promise.all([changeCompetitionRegistration(input), changeCompetitionRegistration(input)]);
    expect(queue).toEqual(["a"]); expect(m.history).toHaveBeenCalledTimes(1);
    queue = ["a", "b"];
    await Promise.all([changeCompetitionRegistration({ ...input, register: false }), changeCompetitionRegistration({ ...input, register: false })]);
    expect(queue).toEqual(["b"]);
    expect(m.push).toHaveBeenCalledTimes(1);
  });
  it("waitlists a signup when full without marking attendance present", async () => {
    queue = ["b"];
    expect(await changeCompetitionRegistration(input)).toMatchObject({ isConfirmed: false, waitlistPosition: 1 });
    expect(m.attendance.mock.calls[0][0].update.present).toBe(false);
    // The registration sets the row, so it is not a decision saved in match attendance.
    expect(m.attendance.mock.calls[0][0].update.decidedAt).toBeNull();
    expect(m.history.mock.calls[0][0]).toMatchObject({ type: "competition_registration", coachGroupId: "coach" });
  });
  it("promotes the first waiting member on cancellation and keeps recreation at the back", async () => {
    queue = ["a", "b", "c"];
    await changeCompetitionRegistration({ ...input, register: false });
    expect(queue).toEqual(["b", "c"]);
    expect(m.push).toHaveBeenCalledWith("b", expect.objectContaining({ data: { type: "competition_promoted", matchId: "match" } }), "competition_promoted");
    expect(await changeCompetitionRegistration(input)).toMatchObject({ waitlistPosition: 2 });
    expect(queue).toEqual(["b", "c", "a"]);
  });
  it("cancelling a waiting member does not promote or duplicate cancellation notices", async () => {
    queue = ["b", "a", "c"];
    await changeCompetitionRegistration({ ...input, register: false });
    await changeCompetitionRegistration({ ...input, register: false });
    expect(m.push).not.toHaveBeenCalled(); expect(m.history).toHaveBeenCalledTimes(1);
  });
  it("rejects inaccessible, unlimited or past events and ineligible players", async () => {
    m.match.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...match, maxSpots: null });
    expect(await changeCompetitionRegistration(input)).toBeNull();
    expect(await changeCompetitionRegistration(input)).toBeNull();
    m.player.mockResolvedValueOnce(null);
    expect(await changeCompetitionRegistration(input)).toBeNull();
    expect(m.create).not.toHaveBeenCalled(); expect(m.history).not.toHaveBeenCalled();
    expect(m.match.mock.calls[0][0].where).toMatchObject({ clubId: "club", eventType: "competition", matchDate: { gte: expect.any(String) } });
  });
  it("does not publish on write failure and keeps a committed signup successful on delivery failure", async () => {
    m.create.mockRejectedValueOnce(new Error("db failure"));
    await expect(changeCompetitionRegistration(input)).rejects.toThrow("db failure");
    expect(m.event).not.toHaveBeenCalled(); expect(m.history).not.toHaveBeenCalled();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.adminPush.mockRejectedValueOnce(new Error("push failure"));
    expect(await changeCompetitionRegistration(input)).toMatchObject({ isConfirmed: true });
    log.mockRestore();
  });
});
describe("competition capacity changes", () => {
  it("promotes or demotes in queue order when capacity changes", async () => {
    queue = ["a", "b"];
    expect(await reconcileCompetition(prisma, { ...match, maxSpots: 2 }, 1)).toEqual([{ playerId: "b", type: "competition_promoted" }]);
    expect(await reconcileCompetition(prisma, match, 2)).toEqual([{ playerId: "b", type: "competition_waitlisted" }]);
  });
  it("removes ineligible reservations and promotes the next eligible member", async () => {
    queue = ["gone", "a", "b"];
    m.players.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    expect(await reconcileCompetition(prisma, match, 1)).toEqual([{ playerId: "gone", type: "competition_registration_removed" }, { playerId: "a", type: "competition_promoted" }]);
    expect(m.remove.mock.calls[0][0].where).toMatchObject({ matchId: "match", playerId: { notIn: ["a", "b"] } });
  });
  it("clears reservations when disabling the limit and restores attendance", async () => {
    queue = ["a", "b"];
    await reconcileCompetition(prisma, { ...match, maxSpots: null }, 1);
    expect(m.remove).toHaveBeenCalledWith({ where: { matchId: "match" } });
    expect(m.attendanceMany).toHaveBeenCalledWith(expect.objectContaining({ data: { present: true, reasonCode: null, reasonText: null, decidedAt: null } }));
  });
  it("clears the saved-decision mark when the limit resets every roster row", async () => {
    queue = ["a", "b"];
    await reconcileCompetition(prisma, match, null);
    for (const [args] of m.attendanceMany.mock.calls) expect(args.data.decidedAt).toBeNull();
  });
  it("validates limits and does not invent a registration for an unregistered member", () => {
    for (const value of [0, -1, 201, 1.5, "2", undefined]) expect(validCompetitionLimit(value)).toBe(false);
    for (const value of [null, 1, 200]) expect(validCompetitionLimit(value)).toBe(true);
    expect(registrationState(["a"], "b", 1)).toMatchObject({ isRegistered: false, isConfirmed: false, waitlistPosition: null });
  });
});

describe("pausing existing competition signups", () => {
  it("locks existing future competitions, removes paused signups and promotes the queue", async () => {
    queue = ["paused", "a", "b"];
    m.matches.mockResolvedValue([match]);
    m.players.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    const updates = await reconcilePausedCompetitions(prisma, "club", "paused", [new Date("2099-12-01T00:00:00Z")]);
    expect(m.matches).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      clubId: "club", registrations: { some: { playerId: "paused" } },
      OR: [{ matchDate: { startsWith: "2099-12-" } }],
      matchDate: { gte: expect.any(String) },
    }) }));
    expect(m.players).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      paymentWaivers: { none: { waivedFor: new Date("2099-12-01T00:00:00Z") } },
    }) }));
    expect(updates[0].notices).toEqual([
      { playerId: "paused", type: "competition_registration_removed" },
      { playerId: "a", type: "competition_promoted" },
    ]);
    expect(m.lock.mock.invocationCallOrder[0]).toBeLessThan(m.list.mock.invocationCallOrder[0]);
    expect(m.push).not.toHaveBeenCalled();
    expect(queue).toEqual(["a", "b"]);
    expect((await reconcilePausedCompetitions(prisma, "club", "paused", [new Date("2099-12-01T00:00:00Z")]))[0].notices).toEqual([]);
  });
  it("rechecks an event after acquiring its lock", async () => {
    m.matches.mockResolvedValue([match]);
    m.match.mockResolvedValue(null);
    expect(await reconcilePausedCompetitions(prisma, "club", "a", [new Date("2099-12-01T00:00:00Z")])).toEqual([]);
    expect(m.remove).not.toHaveBeenCalled();
  });
});
