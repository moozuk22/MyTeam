import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ session: vi.fn(), clubFind: vi.fn(), clubAccess: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: mocks.session }));
vi.mock("@/lib/db", () => ({ prisma: { club: { findUnique: mocks.clubFind } } }));
vi.mock("@/lib/exercise/access", () => ({ canAccessTrainingClub: mocks.clubAccess }));

import { publishTrainingGroupsChanged } from "@/lib/trainingGroupEvents";
import { GET } from "./route";

const CLUB_ID = "8b1f0f4e-3c55-4d1c-9a43-5a7f2f9c1e10";

function eventsRequest(clubId = CLUB_ID, cookie: string | null = "admin_session=token") {
  const controller = new AbortController();
  const request = new NextRequest(`http://localhost/api/admin/clubs/${clubId}/training-groups/events`, {
    headers: cookie ? { cookie } : {},
    signal: controller.signal,
  });
  return { args: [request, { params: Promise.resolve({ id: clubId }) }] as const, controller };
}

describe("GET /api/admin/clubs/[id]/training-groups/events", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ sub: "coach-1", roles: ["coach"] });
    mocks.clubFind.mockResolvedValue({ id: CLUB_ID });
    mocks.clubAccess.mockReturnValue(true);
  });

  it("rejects a request without a session or with another role", async () => {
    expect((await GET(...eventsRequest(CLUB_ID, null).args)).status).toBe(401);
    mocks.session.mockResolvedValue({ sub: "x", roles: ["viewer"] });
    expect((await GET(...eventsRequest().args)).status).toBe(403);
  });

  it("rejects a session without access to the club, an invalid ID, and a club that does not exist", async () => {
    mocks.clubAccess.mockReturnValue(false);
    expect((await GET(...eventsRequest().args)).status).toBe(403);
    expect(mocks.clubAccess).toHaveBeenCalledWith(expect.objectContaining({ roles: ["coach"] }), CLUB_ID);
    mocks.clubAccess.mockReturnValue(true);
    expect((await GET(...eventsRequest("not-a-uuid").args)).status).toBe(404);
    mocks.clubFind.mockResolvedValue(null);
    expect((await GET(...eventsRequest().args)).status).toBe(404);
  });

  it("streams the changes of its club only and stops when the page closes", async () => {
    const { args, controller } = eventsRequest();
    const response = await GET(...args);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(response.headers.get("cache-control")).toContain("no-store");

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    const next = async () => JSON.parse(decoder.decode((await reader.read()).value).replace(/^data: /, "").trim());

    expect(await next()).toMatchObject({ type: "connected" });
    publishTrainingGroupsChanged("33333333-3333-4333-8333-333333333333");
    publishTrainingGroupsChanged(CLUB_ID);
    expect(await next()).toEqual({ type: "training-groups-changed", timestamp: expect.any(Number) });

    controller.abort();
    expect((await reader.read()).done).toBe(true);
    expect(() => publishTrainingGroupsChanged(CLUB_ID)).not.toThrow();
  });
});
