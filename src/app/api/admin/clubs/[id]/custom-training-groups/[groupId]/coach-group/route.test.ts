import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

const m = vi.hoisted(() => ({ session: vi.fn(), move: vi.fn(), trusted: vi.fn(), clubAccess: vi.fn(), publish: vi.fn() }));
vi.mock("@/lib/trainingGroupEvents", () => ({ publishTrainingGroupsChanged: m.publish }));
vi.mock("@/lib/exercise/access", () => ({ canAccessTrainingClub: m.clubAccess }));
vi.mock("@/lib/adminAuth", () => ({ verifyAdminToken: m.session }));
vi.mock("@/lib/requestOrigin", () => ({ hasTrustedOrigin: m.trusted }));
vi.mock("@/lib/trainingGroupMove", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/trainingGroupMove")>()),
  moveTrainingGroupToCoachGroup: m.move,
}));
import { PATCH } from "./route";
import { TrainingGroupMoveError, TRAINING_GROUP_ALREADY_MOVED_ERROR } from "@/lib/trainingGroupMove";

const club = "11111111-1111-4111-8111-111111111111";
const group = "22222222-2222-4222-8222-222222222222";
const target = "33333333-3333-4333-8333-333333333333";
const source = "44444444-4444-4444-8444-444444444444";
const context = { params: Promise.resolve({ id: club, groupId: group }) };
const request = (body: unknown, cookie = "admin_session=test") => new NextRequest(`http://localhost/api/admin/clubs/${club}/custom-training-groups/${group}/coach-group`, {
  method: "PATCH", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
});

beforeEach(() => {
  vi.resetAllMocks();
  m.session.mockResolvedValue({ roles: ["admin", "coach"] });
  m.trusted.mockReturnValue(true);
  m.clubAccess.mockReturnValue(true);
  m.move.mockResolvedValue({ id: group, coachGroupId: target, moved: true });
});

it("moves the training group for an admin", async () => {
  const response = await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect(response.status).toBe(200);
  expect(m.move).toHaveBeenCalledWith(club, group, target, source);
});

it("moves the training group to the club level", async () => {
  expect((await PATCH(request({ coachGroupId: null, fromCoachGroupId: source }), context)).status).toBe(200);
  expect(m.move).toHaveBeenCalledWith(club, group, null, source);
});

it("requires a session", async () => {
  m.session.mockResolvedValue(null);
  expect((await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }, ""), context)).status).toBe(401);
  expect(m.move).not.toHaveBeenCalled();
});

it("rejects a coach", async () => {
  m.session.mockResolvedValue({ roles: ["coach"] });
  expect((await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context)).status).toBe(403);
  expect(m.move).not.toHaveBeenCalled();
});

it("rejects an untrusted origin", async () => {
  m.trusted.mockReturnValue(false);
  expect((await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context)).status).toBe(403);
  expect(m.move).not.toHaveBeenCalled();
});

it.each([[{}], [{ coachGroupId: "x", fromCoachGroupId: null }], [{ coachGroupId: 5, fromCoachGroupId: null }], [{ coachGroupId: null }], [{ coachGroupId: null, fromCoachGroupId: "x" }]])("rejects an invalid target or source %j", async (body) => {
  expect((await PATCH(request(body), context)).status).toBe(400);
  expect(m.move).not.toHaveBeenCalled();
});

it("returns the domain error status", async () => {
  m.move.mockRejectedValue(new TrainingGroupMoveError("Групата за треньори не е намерена.", 404));
  const response = await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect(response.status).toBe(404);
  expect((await response.json()).error).toBe("Групата за треньори не е намерена.");
});

it("accepts a training group at the club level as the source", async () => {
  expect((await PATCH(request({ coachGroupId: target, fromCoachGroupId: null }), context)).status).toBe(200);
  expect(m.move).toHaveBeenCalledWith(club, group, target, null);
});

it.each([
  ["P2003", "Групата за треньори вече не съществува"],
  ["P2034", "Данните се промениха"],
])("returns 409 with a retry message when the data changes during the move (%s)", async (code, message) => {
  m.move.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("conflict", { code, clientVersion: "test" }));
  const response = await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect(response.status).toBe(409);
  expect((await response.json()).error).toContain(message);
});

it("marks a deleted target coach group, so the panel loads the coach groups again", async () => {
  m.move.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("fk", { code: "P2003", clientVersion: "test" }));
  const response = await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect((await response.json()).code).toBe("target_missing");
});

it("marks the refusal when another admin already moved the training group", async () => {
  m.move.mockRejectedValue(new TrainingGroupMoveError(TRAINING_GROUP_ALREADY_MOVED_ERROR, 409, "already_moved"));
  const response = await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: TRAINING_GROUP_ALREADY_MOVED_ERROR, code: "already_moved" });
});

it("rejects a session without access to the club before it moves anything", async () => {
  // Today every admin passes canAccessTrainingClub. Phase 1 makes the check club-scoped.
  m.clubAccess.mockReturnValue(false);
  expect((await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context)).status).toBe(403);
  expect(m.clubAccess).toHaveBeenCalledWith(expect.objectContaining({ roles: ["admin", "coach"] }), club);
  expect(m.move).not.toHaveBeenCalled();
});

it("publishes a live update only after a real move", async () => {
  await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect(m.publish).toHaveBeenCalledWith(club);
  m.publish.mockClear();
  // A repeated move to the same target changes nothing.
  m.move.mockResolvedValue({ id: group, coachGroupId: target, moved: false });
  await PATCH(request({ coachGroupId: target, fromCoachGroupId: target }), context);
  m.move.mockRejectedValue(new TrainingGroupMoveError(TRAINING_GROUP_ALREADY_MOVED_ERROR, 409, "already_moved"));
  await PATCH(request({ coachGroupId: target, fromCoachGroupId: source }), context);
  expect(m.publish).not.toHaveBeenCalled();
});
