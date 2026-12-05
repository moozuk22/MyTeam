import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

const m = vi.hoisted(() => ({ session: vi.fn(), update: vi.fn(), trusted: vi.fn(), publish: vi.fn() }));
vi.mock("@/lib/trainingGroupEvents", () => ({ publishTrainingGroupsChanged: m.publish }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: m.session }));
vi.mock("@/lib/requestOrigin", () => ({ hasTrustedOrigin: m.trusted }));
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/clubFees", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/clubFees")>()),
  updateClubFees: m.update,
}));
import { DELETE, PATCH } from "./route";
import { FeeSettingsError, coachGroupHasTrainingGroupsMessage, COACH_GROUP_CHANGED_ERROR } from "@/lib/clubFees";

const club = "11111111-1111-4111-8111-111111111111";
const group = "22222222-2222-4222-8222-222222222222";
const context = { params: Promise.resolve({ id: club, groupId: group }) };
const request = () => new NextRequest(`http://localhost/api/admin/clubs/${club}/coach-groups/${group}`, {
  method: "DELETE", headers: { cookie: "admin_session=test" },
});
const linked = [{ id: "blue", name: "Сини" }];
const refused = () => new FeeSettingsError(coachGroupHasTrainingGroupsMessage(["Сини"]), 409, [], linked);

beforeEach(() => {
  vi.resetAllMocks();
  m.session.mockResolvedValue({ roles: ["admin", "coach"] });
  m.trusted.mockReturnValue(true);
  m.update.mockResolvedValue({});
});

it("deletes a coach group without training groups", async () => {
  expect((await DELETE(request(), context)).status).toBe(200);
  expect(m.update).toHaveBeenCalledWith(club, { deleteGroupId: group });
  expect(m.publish).toHaveBeenCalledWith(club);
});

it("does not publish when the delete is refused", async () => {
  m.update.mockRejectedValue(refused());
  await DELETE(request(), context);
  expect(m.publish).not.toHaveBeenCalled();
});

it("gives an admin the training groups to move", async () => {
  m.update.mockRejectedValue(refused());
  const response = await DELETE(request(), context);
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ trainingGroups: linked, error: expect.stringContaining("Преместете") });
});

it("lets a coach delete an empty coach group", async () => {
  m.session.mockResolvedValue({ roles: ["coach"] });
  expect((await DELETE(request(), context)).status).toBe(200);
});

it("tells a coach to ask an administrator and gives no move list", async () => {
  m.session.mockResolvedValue({ roles: ["coach"] });
  m.update.mockRejectedValue(refused());
  const response = await DELETE(request(), context);
  expect(response.status).toBe(409);
  const body = await response.json();
  expect(body.trainingGroups).toEqual([]);
  expect(body.error).toContain("Обърнете се към администратор");
});

it("rejects a coach from another club before it touches the group", async () => {
  m.session.mockResolvedValue({ roles: ["coach"], defaultClubId: "33333333-3333-4333-8333-333333333333" });
  expect((await DELETE(request(), context)).status).toBe(403);
  expect(m.update).not.toHaveBeenCalled();
});

it("rejects an untrusted origin", async () => {
  m.trusted.mockReturnValue(false);
  expect((await DELETE(request(), context)).status).toBe(403);
  expect(m.update).not.toHaveBeenCalled();
});

it("returns a retry message when a training group is added during the delete", async () => {
  m.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2003", clientVersion: "test", meta: { field_name: "club_custom_training_groups_coach_group_id_fkey (index)" } }));
  const response = await DELETE(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).error).toBe(COACH_GROUP_CHANGED_ERROR);
});

it("returns a general retry message for other concurrent changes", async () => {
  m.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2034", clientVersion: "test" }));
  const response = await DELETE(request(), context);
  expect(response.status).toBe(409);
  const { error } = await response.json();
  expect(error).not.toBe(COACH_GROUP_CHANGED_ERROR);
  expect(error).toContain("Опитайте отново");
});

it("returns a general retry message for a foreign key error on another table, and logs it", async () => {
  // For example, a player was moved to a coach group that another admin deleted at the same time.
  m.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("fk", { code: "P2003", clientVersion: "test", meta: { field_name: "players_billing_coach_group_id_fkey (index)" } }));
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await DELETE(request(), context);
  // A lasting foreign key problem must show in the logs, not only as a retry message.
  expect(logged).toHaveBeenCalledWith(expect.stringContaining("foreign key"), expect.objectContaining({ meta: expect.anything() }));
  logged.mockRestore();
  expect(response.status).toBe(409);
  const { error } = await response.json();
  expect(error).not.toBe(COACH_GROUP_CHANGED_ERROR);
  expect(error).toContain("Опитайте отново");
});

it("returns a general retry message for a deadlock in a raw query", async () => {
  m.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("raw", { code: "P2010", clientVersion: "test", meta: { code: "40P01" } }));
  const response = await DELETE(request(), context);
  expect(response.status).toBe(409);
  expect((await response.json()).error).toContain("Опитайте отново");
});

const renameRequest = () => new NextRequest(`http://localhost/api/admin/clubs/${club}/coach-groups/${group}`, {
  method: "PATCH", headers: { cookie: "admin_session=test", "Content-Type": "application/json" }, body: JSON.stringify({ name: "Нови" }),
});

it("rejects a rename from an untrusted origin", async () => {
  m.trusted.mockReturnValue(false);
  expect((await PATCH(renameRequest(), context)).status).toBe(403);
});

it("rejects a rename by a coach from another club", async () => {
  m.session.mockResolvedValue({ roles: ["coach"], defaultClubId: "33333333-3333-4333-8333-333333333333" });
  expect((await PATCH(renameRequest(), context)).status).toBe(403);
});
