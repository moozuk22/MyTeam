import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ verify: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { partnerDiscount: { create: mocks.create, update: mocks.update } } }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: mocks.verify }));
import { POST, PUT } from "./route";
beforeEach(() => { vi.clearAllMocks(); mocks.verify.mockResolvedValue({ roles: ["admin"] }); mocks.create.mockResolvedValue({ id: "p" }); mocks.update.mockResolvedValue({ id: "p" }); });
const request = (body: object, cookie = true) => new NextRequest("http://localhost/api/admin/discounts", { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie: "admin_session=test" } : {}) }, body: JSON.stringify(body) });
it.each([POST, PUT])("persists and clears optional contact fields", async (handler) => {
  expect((await handler(request({ id: "p", name: "Partner", phoneNumber: " +359 888 123456 ", callButtonText: " Резервирай ", storeButtonText: " " }))).status).toBe(200);
  const write = handler === POST ? mocks.create : mocks.update;
  expect(write).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ phoneNumber: "+359 888 123456", callButtonText: "Резервирай", storeButtonText: null }) }));
  await handler(request({ id: "p", phoneNumber: "", callButtonText: null }));
  expect(write).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ phoneNumber: null, callButtonText: null }) }));
});
it.each([POST, PUT])("rejects malformed phones before writing", async (handler) => {
  expect((await handler(request({ phoneNumber: "javascript:alert(1)" }))).status).toBe(400);
  expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
});
it.each([POST, PUT])("preserves authentication and role checks", async (handler) => {
  expect((await handler(request({}, false))).status).toBe(401);
  mocks.verify.mockResolvedValue({ roles: ["coach"] });
  expect((await handler(request({}))).status).toBe(403);
  expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
});
