import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ session: vi.fn(), player: vi.fn(), lock: vi.fn(), create: vi.fn(), remove: vi.fn(), reconcile: vi.fn(), notify: vi.fn(), event: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: m.session }));
vi.mock("@/lib/memberEvents", () => ({ publishMemberUpdated: m.event }));
vi.mock("@/lib/competitionRegistration", () => ({ reconcilePausedCompetitions: m.reconcile, notifyCompetitionMembers: m.notify }));
vi.mock("@/lib/db", () => {
  const db = { $queryRaw: m.lock, player: { findUnique: m.player }, paymentWaiver: { createMany: m.create, deleteMany: m.remove, findMany: async () => [] }, card: { findMany: async () => [] } };
  return { prisma: { ...db, $transaction: async (fn: (tx: unknown) => unknown) => fn(db) }, withPrismaPoolRetry: (fn: () => unknown) => fn() };
});
import { PATCH } from "./route";
const context = { params: Promise.resolve({ id: "player" }) };
const request = (mode = "pause") => new NextRequest("http://localhost/api/admin/members/player", { method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json" }, body: JSON.stringify({ action: "manage_pause_months", mode, months: ["2099-12-01"] }) });
beforeEach(() => {
  vi.resetAllMocks();
  m.session.mockResolvedValue({ roles: ["admin"] });
  m.player.mockResolvedValue({ id: "player", clubId: "club", status: "paid", club: { paymentWorkflow: "calendar_month" } });
  m.reconcile.mockResolvedValue([{ match: { id: "match" }, notices: [] }]);
});
it("reconciles existing signups after saving the pause and notifies after the transaction", async () => {
  expect((await PATCH(request(), context)).status).toBe(200);
  expect(m.reconcile).toHaveBeenCalledWith(expect.anything(), "club", "player", [new Date("2099-12-01T00:00:00Z")]);
  expect(m.create.mock.invocationCallOrder[0]).toBeLessThan(m.reconcile.mock.invocationCallOrder[0]);
  expect(m.reconcile.mock.invocationCallOrder[0]).toBeLessThan(m.notify.mock.invocationCallOrder[0]);
});
it("does not restore cancelled signups when removing a pause", async () => {
  expect((await PATCH(request("remove"), context)).status).toBe(200);
  expect(m.remove).toHaveBeenCalled();
  expect(m.reconcile).not.toHaveBeenCalled(); expect(m.notify).not.toHaveBeenCalled();
});
it("does not notify after a failed pause transaction", async () => {
  m.reconcile.mockRejectedValue(new Error("failure"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await PATCH(request(), context)).status).toBe(500);
  expect(m.notify).not.toHaveBeenCalled(); expect(m.event).not.toHaveBeenCalled();
  log.mockRestore();
});
it("rejects a coach from another club before touching reservations", async () => {
  m.session.mockResolvedValue({ roles: ["coach"], defaultClubId: "other" });
  expect((await PATCH(request(), context)).status).toBe(403);
  expect(m.reconcile).not.toHaveBeenCalled(); expect(m.create).not.toHaveBeenCalled();
});
