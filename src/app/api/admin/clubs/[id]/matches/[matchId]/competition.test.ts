import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ auth: vi.fn(), find: vi.fn(), update: vi.fn(), lock: vi.fn(), reconcile: vi.fn(), notify: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: m.auth }));
vi.mock("@/lib/db", () => { const db = { $queryRaw: m.lock, clubMatch: { findFirst: m.find, update: m.update, delete: m.remove } }; return { prisma: { ...db, $transaction: async (fn: (tx: unknown) => unknown) => fn(db) } }; });
vi.mock("@/lib/competitionRegistration", async (original) => ({ ...await original<typeof import("@/lib/competitionRegistration")>(), reconcileCompetition: m.reconcile, notifyCompetitionMembers: m.notify }));
vi.mock("@/lib/matchConflicts", () => ({ getMatchOverlapWarnings: async () => [] }));
vi.mock("@/lib/push/matchScheduleNotifications", () => ({ hasMatchScheduleChanged: () => false, sendMatchScheduleNotifications: vi.fn() }));
import { PATCH, DELETE } from "./route";
const match = { id: "match", clubId: "club", customGroupId: null, teamGroups: [], eventType: "competition", maxSpots: 2, matchDate: "2099-12-01", matchTime: "15:00", durationMinutes: 90, isHome: true, homeScore: null, awayScore: null };
const context = { params: Promise.resolve({ id: "club", matchId: "match" }) };
function patch(body: unknown) { return PATCH(new NextRequest("http://localhost/api/admin/clubs/club/matches/match", { method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json" }, body: JSON.stringify(body) }), context); }
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue({ roles: ["admin"] }); m.find.mockResolvedValue(match); m.remove.mockResolvedValue(match); m.update.mockImplementation(async ({ data }) => ({ ...match, ...data })); m.reconcile.mockResolvedValue([{ playerId: "a", type: "competition_promoted" }]); });
it("locks the competition and reconciles attendance within the same transaction before notifying", async () => {
 expect((await patch({ maxSpots: 3 })).status).toBe(200);
 expect(m.lock.mock.invocationCallOrder[0]).toBeLessThan(m.update.mock.invocationCallOrder[0]);
 expect(m.reconcile).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ maxSpots: 3 }), 2);
 expect(m.reconcile.mock.invocationCallOrder[0]).toBeLessThan(m.notify.mock.invocationCallOrder[0]);
 expect(m.update.mock.calls[0][0].where).toMatchObject({ clubId: "club", maxSpots: 2, customGroupId: null });
});
it("rejects stale capacity edits and does not announce failed writes", async () => {
 m.find.mockResolvedValueOnce(match).mockResolvedValueOnce({ ...match, maxSpots: 5 });
 expect((await patch({ maxSpots: 3 })).status).toBe(409);
 expect(m.update).not.toHaveBeenCalled(); expect(m.notify).not.toHaveBeenCalled();
 m.update.mockRejectedValueOnce(new Error("db failure"));
 await expect(patch({ maxSpots: 3 })).rejects.toThrow("db failure");
 expect(m.notify).not.toHaveBeenCalled();
});
it("disables signup when converting to another event type", async () => {
 expect((await patch({ eventType: "match" })).status).toBe(200);
 expect(m.update.mock.calls[0][0].data).toMatchObject({ maxSpots: null });
 expect(m.reconcile).toHaveBeenCalled();
});
it("rejects invalid limits, wrong clubs, and coach writes from the main page", async () => {
 expect((await patch({ maxSpots: 0 })).status).toBe(400);
 m.auth.mockResolvedValueOnce({ roles: ["coach"], defaultClubId: "other" });
 expect((await patch({ maxSpots: 3 })).status).toBe(403);
 m.auth.mockResolvedValueOnce({ roles: ["coach"] });
 expect((await patch({ maxSpots: 3 })).status).toBe(403);
 expect(m.update).not.toHaveBeenCalled();
});
it("announces cancellation only after deletion succeeds", async () => {
 const request = () => new NextRequest("http://localhost/api/admin/clubs/club/matches/match", { method: "DELETE", headers: { cookie: "admin_session=test" } });
 expect((await DELETE(request(), context)).status).toBe(200);
 expect(m.notify).toHaveBeenCalledWith(match, [], false, true);
 m.notify.mockClear(); m.remove.mockRejectedValueOnce(new Error("db failure"));
 await expect(DELETE(request(), context)).rejects.toThrow("db failure");
 expect(m.notify).not.toHaveBeenCalled();
});
