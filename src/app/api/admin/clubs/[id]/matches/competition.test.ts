import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ auth: vi.fn(), club: vi.fn(), players: vi.fn(), create: vi.fn(), group: vi.fn(), notify: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: { club: { findUnique: m.club }, player: { findMany: m.players }, clubMatch: { create: m.create }, clubCustomTrainingGroup: { findFirst: m.group } } }));
vi.mock("@/lib/push/matchScheduleNotifications", () => ({ sendMatchScheduleNotifications: vi.fn() }));
vi.mock("@/lib/matchConflicts", () => ({ getMatchOverlapWarnings: async () => [] }));
vi.mock("@/lib/competitionRegistration", async (original) => ({ ...await original<typeof import("@/lib/competitionRegistration")>(), notifyCompetitionMembers: m.notify }));
import { POST } from "./route";
const body = { eventType: "competition", category: "official", location: "Зала", matchDate: "2099-12-01", matchTime: "15:00", maxSpots: 2 };
const groupId = "10000000-0000-4000-8000-000000000001";
function create(overrides = {}, referer?: string) { return POST(new NextRequest("http://localhost/api/admin/clubs/club/matches", { method: "POST", headers: { cookie: "admin_session=test", "Content-Type": "application/json", ...(referer ? { referer } : {}) }, body: JSON.stringify({ ...body, ...overrides }) }), { params: Promise.resolve({ id: "club" }) }); }
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue({ roles: ["admin"] }); m.club.mockResolvedValue({ id: "club" }); m.players.mockResolvedValue([{ id: "a" }]); m.create.mockImplementation(async ({ data }) => ({ id: "match", ...data })); m.group.mockResolvedValue({ id: groupId }); });
it("creates a limited competition with nobody automatically confirmed and announces signup", async () => {
 expect((await create()).status).toBe(201);
 expect(m.create.mock.calls[0][0].data).toMatchObject({ maxSpots: 2, attendanceEnabled: true, players: { create: [{ playerId: "a", present: false }] } });
 expect(m.notify).toHaveBeenCalledWith(expect.objectContaining({ maxSpots: 2 }), [], true);
});
it.each([0,201,1.5,"2"])("rejects invalid capacity %s without writing or announcing", async (maxSpots) => {
 expect((await create({ maxSpots })).status).toBe(400); expect(m.create).not.toHaveBeenCalled(); expect(m.notify).not.toHaveBeenCalled();
});
it("rejects limiting other event types", async () => { expect((await create({ eventType: "match" })).status).toBe(400); });
it("requires authentication and coach ownership rather than a remembered club", async () => {
 m.auth.mockResolvedValueOnce(null); expect((await create()).status).toBe(401);
 m.auth.mockResolvedValue({ roles: ["coach"], defaultClubId: "other" }); expect((await create()).status).toBe(403);
 m.auth.mockResolvedValue({ roles: ["coach"], defaultClubId: "club" }); expect((await create()).status).toBe(403);
 m.group.mockResolvedValue(null);
 expect((await create({ customGroupId: groupId }, `http://localhost/admin/members?coachGroupId=${groupId}`)).status).toBe(403);
 expect(m.create).not.toHaveBeenCalled();
});
it("allows coaches to limit only a custom team belonging to their club and coach page", async () => {
 m.auth.mockResolvedValue({ roles: ["coach"], defaultClubId: "club" });
 expect((await create({ customGroupId: groupId }, `http://localhost/admin/members?coachGroupId=${groupId}`)).status).toBe(201);
 expect(m.group.mock.calls[0][0].where).toMatchObject({ id: groupId, clubId: "club", coachGroupId: groupId });
});
