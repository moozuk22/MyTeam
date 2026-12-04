import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ card: vi.fn(), change: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { card: { findFirst: m.card } } }));
vi.mock("@/lib/competitionRegistration", () => ({ changeCompetitionRegistration: m.change }));
import { POST, DELETE } from "./route";
const matchId = "10000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ cardCode: " test ", matchId }) };
beforeEach(() => { vi.resetAllMocks(); m.card.mockResolvedValue({ player: { id: "player", clubId: "club" } }); m.change.mockResolvedValue({ isRegistered: true, isConfirmed: false, waitlistPosition: 1, spotsRemaining: 0 }); });
it.each([[POST, true], [DELETE, false]] as const)("resolves the active card and scopes registration to its own club", async (handler, register) => {
  const response = await handler(new NextRequest("http://localhost/api/register", { method: register ? "POST" : "DELETE" }), context);
  expect(response.status).toBe(200);
  expect(m.card.mock.calls[0][0].where).toEqual({ cardCode: "TEST", isActive: true, player: { isActive: true } });
  expect(m.change).toHaveBeenCalledWith({ matchId, playerId: "player", clubId: "club", register });
});
it("rejects cross-origin calls and malformed IDs before looking up cards", async () => {
  expect((await POST(new NextRequest("http://localhost/api/register", { method: "POST", headers: { origin: "https://untrusted.invalid" } }), context)).status).toBe(403);
  expect((await POST(new NextRequest("http://localhost/api/register", { method: "POST" }), { params: Promise.resolve({ cardCode: "test", matchId: "bad" }) })).status).toBe(400);
  expect(m.card).not.toHaveBeenCalled();
});
it("rejects inactive/missing cards and inaccessible competitions", async () => {
  m.card.mockResolvedValueOnce(null);
  expect((await POST(new NextRequest("http://localhost/api/register", { method: "POST" }), context)).status).toBe(404);
  expect(m.change).not.toHaveBeenCalled();
  m.change.mockResolvedValueOnce(null);
  expect((await POST(new NextRequest("http://localhost/api/register", { method: "POST" }), context)).status).toBe(404);
});
