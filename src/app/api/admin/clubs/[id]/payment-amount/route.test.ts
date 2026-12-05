import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { PATCH } from "./route";
import { FeeSettingsError, coachGroupHasTrainingGroupsMessage, COACH_GROUP_CHANGED_ERROR } from "@/lib/clubFees";
const mocks = vi.hoisted(() => ({ verifyAdminToken: vi.fn(), updateClubFees: vi.fn(), publish: vi.fn() }));
vi.mock("@/lib/trainingGroupEvents", () => ({ publishTrainingGroupsChanged: mocks.publish }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: mocks.verifyAdminToken }));
vi.mock("@/lib/clubFees", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/clubFees")>(), updateClubFees: mocks.updateClubFees }));
function request() {
  return new NextRequest("http://localhost/api/admin/clubs/club-1/payment-amount", {
    method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json" }, body: JSON.stringify({ paymentAmount: "21" }),
  });
}
beforeEach(() => { vi.clearAllMocks(); mocks.updateClubFees.mockResolvedValue({ paymentAmount: "21.00" }); });
it.each(["coach", "admin"])("allows a %s to edit fee settings", async (role) => {
  mocks.verifyAdminToken.mockResolvedValue({ roles: [role] });
  expect((await PATCH(request(), { params: Promise.resolve({ id: "club-1" }) })).status).toBe(200);
  expect(mocks.updateClubFees).toHaveBeenCalledWith("club-1", { paymentAmount: "21" });
});
it.each([[{ roles: ["member"] }, 403], [null, 401]])("rejects unauthorized access", async (session, status) => {
  mocks.verifyAdminToken.mockResolvedValue(session);
  expect((await PATCH(request(), { params: Promise.resolve({ id: "club-1" }) })).status).toBe(status);
  expect(mocks.updateClubFees).not.toHaveBeenCalled();
});

describe("coach group delete from the fee window", () => {
  const linked = [{ id: "blue", name: "Сини" }];
  const deleteRequest = () => new NextRequest("http://localhost/api/admin/clubs/club-1/payment-amount", {
    method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json" },
    body: JSON.stringify({ deleteGroupId: "group-1", assignments: {} }),
  });
  const context = { params: Promise.resolve({ id: "club-1" }) };

  it("tells a coach to ask an administrator and gives no move list", async () => {
    mocks.verifyAdminToken.mockResolvedValue({ roles: ["coach"] });
    mocks.updateClubFees.mockRejectedValue(new FeeSettingsError(coachGroupHasTrainingGroupsMessage(["Сини"]), 409, [], linked));
    const response = await PATCH(deleteRequest(), context);
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.error).toContain("Обърнете се към администратор");
    expect(body.trainingGroups).toEqual([]);
  });

  it("tells an administrator where to move the training groups, because the fee window cannot move them", async () => {
    mocks.verifyAdminToken.mockResolvedValue({ roles: ["admin"] });
    mocks.updateClubFees.mockRejectedValue(new FeeSettingsError(coachGroupHasTrainingGroupsMessage(["Сини"]), 409, [], linked));
    const response = await PATCH(deleteRequest(), context);
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.error).toContain("Сини");
    expect(body.error).toContain("„Групи за треньори“");
    expect(body.trainingGroups).toEqual([]);
  });

  it("returns 409 when a training group is added during the delete", async () => {
    mocks.verifyAdminToken.mockResolvedValue({ roles: ["coach"] });
    mocks.updateClubFees.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("fk", { code: "P2003", clientVersion: "test", meta: { field_name: "club_custom_training_groups_coach_group_id_fkey (index)" } }));
    const response = await PATCH(deleteRequest(), context);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe(COACH_GROUP_CHANGED_ERROR);
  });

  it("returns 409 with a general retry message for a concurrent change", async () => {
    mocks.verifyAdminToken.mockResolvedValue({ roles: ["coach"] });
    mocks.updateClubFees.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2034", clientVersion: "test" }));
    const response = await PATCH(deleteRequest(), context);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("Опитайте отново");
  });
});

describe("request checks", () => {
  const context = { params: Promise.resolve({ id: "club-1" }) };
  it("rejects a save from another site", async () => {
    mocks.verifyAdminToken.mockResolvedValue({ roles: ["admin"] });
    const response = await PATCH(new NextRequest("http://localhost/api/admin/clubs/club-1/payment-amount", {
      method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ deleteGroupId: "group-1" }),
    }), context);
    expect(response.status).toBe(403);
    expect(mocks.updateClubFees).not.toHaveBeenCalled();
  });
  it("rejects a coach from another club", async () => {
    mocks.verifyAdminToken.mockResolvedValue({ roles: ["coach"], defaultClubId: "club-2" });
    expect((await PATCH(request(), context)).status).toBe(403);
    expect(mocks.updateClubFees).not.toHaveBeenCalled();
  });
});

describe("live updates after a coach group delete from the fee window", () => {
  const context = { params: Promise.resolve({ id: "club-1" }) };
  const save = (body: unknown) => new NextRequest("http://localhost/api/admin/clubs/club-1/payment-amount", {
    method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  beforeEach(() => mocks.verifyAdminToken.mockResolvedValue({ roles: ["admin"] }));

  it("publishes after the delete is saved", async () => {
    expect((await PATCH(save({ deleteGroupId: "group-1" }), context)).status).toBe(200);
    expect(mocks.publish).toHaveBeenCalledWith("club-1");
  });

  it("does not publish for a fee edit, a preview, or a refused delete", async () => {
    await PATCH(save({ paymentAmount: "21" }), context);
    await PATCH(save({ deleteGroupId: "group-1", preview: true }), context);
    mocks.updateClubFees.mockRejectedValueOnce(new FeeSettingsError("refused", 409));
    await PATCH(save({ deleteGroupId: "group-1" }), context);
    expect(mocks.publish).not.toHaveBeenCalled();
  });
});
