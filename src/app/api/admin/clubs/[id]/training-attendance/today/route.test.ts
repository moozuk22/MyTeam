import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), players: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: mocks.auth }));
vi.mock("@/lib/db", () => ({ prisma: {
  club: { findUnique: vi.fn().mockResolvedValue({ id: "club", trainingGroupMode: "custom_group" }) },
  clubTrainingGroupSchedule: { findMany: vi.fn().mockResolvedValue([]) },
  clubTrainingScheduleGroup: { findMany: vi.fn().mockResolvedValue([]) },
  clubCustomTrainingGroup: { findMany: vi.fn().mockResolvedValue([{ id: "group", name: "Group", trainingDates: ["2026-12-15"], players: [{ playerId: "paused" }, { playerId: "active" }] }]) },
  player: { findMany: mocks.players },
  trainingOptOut: { findMany: vi.fn().mockResolvedValue([]) },
  trainingNote: { findFirst: vi.fn().mockResolvedValue(null) },
} }));
afterEach(() => vi.useRealTimers());

it("uses pause-aware eligible members for today's custom-group totals", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
  mocks.auth.mockResolvedValue({ roles: ["admin"] });
  mocks.players.mockResolvedValue([{ id: "active", teamGroup: 2012 }]);
  const response = await GET(new NextRequest("http://localhost/api/admin/clubs/club/training-attendance/today", { headers: { cookie: "admin_session=test" } }), { params: Promise.resolve({ id: "club" }) });
  expect(response.status).toBe(200);
  expect((await response.json()).sessions[0].stats).toEqual({ total: 1, attending: 1, optedOut: 0 });
  expect(mocks.players.mock.calls[0][0].where).toMatchObject({ clubId: "club", isActive: true, OR: [
    { paymentWaivers: { none: { waivedFor: new Date("2026-12-01") } } },
    { trainingSessionRows: { some: { trainingSession: { clubId: "club", trainingDate: new Date("2026-12-15") }, OR: [{ attendanceRecorded: true }, { creditChargedAt: { not: null } }] } } },
  ] });
});
