import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ verify: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: mocks.verify }));
vi.mock("@/lib/db", () => ({
  prisma: { coachGroup: { findMany: mocks.findMany } },
  withPrismaPoolRetry: (operation: () => Promise<unknown>) => operation(),
}));
const clubId = "11111111-1111-4111-8111-111111111111";
function request(query = `clubId=${clubId}`) {
  return new NextRequest(`http://localhost/api/admin/members/coach-push-devices?${query}`, {
    headers: { cookie: "admin_session=test" },
  });
}

describe("admin-only club coach device counts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verify.mockResolvedValue({ roles: ["admin"] });
    mocks.findMany.mockResolvedValue([]);
  });

  it.each([[null, 401], [{ roles: [] }, 403], [{ roles: ["coach"], defaultClubId: clubId }, 403]])("rejects unauthorized access %j", async (session, status) => {
    mocks.verify.mockResolvedValue(session);
    expect((await GET(request())).status).toBe(status);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("rejects a missing session cookie", async () => {
    const response = await GET(new NextRequest(`http://localhost/api/admin/members/coach-push-devices?clubId=${clubId}`));
    expect(response.status).toBe(401);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it.each(["", "clubId=invalid"])("requires a valid explicit club: %s", async (query) => {
    expect((await GET(request(query))).status).toBe(400);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("allows admins to retrieve club-wide counts, including zero, regardless of page group filters", async () => {
    mocks.findMany.mockResolvedValue([
      { id: "one", name: "Иван Иванов", _count: { adminPushSubscriptions: 3 } },
      { id: "two", name: "Петър Петров", _count: { adminPushSubscriptions: 0 } },
    ]);
    const response = await GET(request(`clubId=${clubId}&coachGroupId=other`));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ coaches: [
      { id: "one", fullName: "Иван Иванов", activeDeviceCount: 3 },
      { id: "two", fullName: "Петър Петров", activeDeviceCount: 0 },
    ] });
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { clubId },
      select: { id: true, name: true, _count: { select: { adminPushSubscriptions: { where: { clubId, isActive: true } } } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  });

  it("returns an empty list for a club without coaches", async () => {
    expect(await (await GET(request())).json()).toEqual({ coaches: [] });
  });
  it("returns a safe error when the database fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.findMany.mockRejectedValueOnce(new Error("internal failure"));
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Неуспешно зареждане на устройствата." });
    log.mockRestore();
  });
  it("uses only the requested club in both group and subscription scopes", async () => {
    const otherClub = "22222222-2222-4222-8222-222222222222";
    mocks.verify.mockResolvedValue({ roles: ["admin"], defaultClubId: clubId });
    mocks.findMany.mockResolvedValueOnce([]);
    await GET(request(`clubId=${otherClub}`));
    expect(mocks.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { clubId: otherClub },
      select: expect.objectContaining({ _count: { select: { adminPushSubscriptions: { where: { clubId: otherClub, isActive: true } } } } }),
    }));
  });
});
