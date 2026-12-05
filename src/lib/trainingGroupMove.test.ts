import { beforeEach, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  clubCustomTrainingGroup: { findFirst: vi.fn(), update: vi.fn() },
  coachGroup: { findFirst: vi.fn() },
  trainingSession: { updateMany: vi.fn(), deleteMany: vi.fn() },
  trainingSessionPlayer: { deleteMany: vi.fn() },
  attendanceMembership: { updateMany: vi.fn(), deleteMany: vi.fn() },
  clubCustomTrainingGroupPlayer: { deleteMany: vi.fn() },
}));
const transaction = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { $transaction: transaction } }));
import { moveTrainingGroupToCoachGroup } from "@/lib/trainingGroupMove";

beforeEach(() => {
  vi.resetAllMocks();
  transaction.mockImplementation((callback: (client: typeof tx) => unknown) => callback(tx));
  tx.clubCustomTrainingGroup.findFirst.mockResolvedValue({ id: "blue", coachGroupId: "old" });
  tx.coachGroup.findFirst.mockResolvedValue({ id: "new" });
});

it("changes only the owner of the training group and keeps its history", async () => {
  await expect(moveTrainingGroupToCoachGroup("club", "blue", "new", "old")).resolves.toEqual({ id: "blue", coachGroupId: "new", moved: true });
  expect(tx.clubCustomTrainingGroup.update).toHaveBeenCalledWith({ where: { id: "blue" }, data: { coachGroupId: "new" } });
  for (const write of [tx.trainingSession.updateMany, tx.trainingSession.deleteMany, tx.trainingSessionPlayer.deleteMany,
    tx.attendanceMembership.updateMany, tx.attendanceMembership.deleteMany, tx.clubCustomTrainingGroupPlayer.deleteMany]) {
    expect(write).not.toHaveBeenCalled();
  }
  expect(transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
});

it("moves a training group to the club level", async () => {
  await moveTrainingGroupToCoachGroup("club", "blue", null, "old");
  expect(tx.coachGroup.findFirst).not.toHaveBeenCalled();
  expect(tx.clubCustomTrainingGroup.update).toHaveBeenCalledWith({ where: { id: "blue" }, data: { coachGroupId: null } });
});

it("rejects a training group from another club", async () => {
  tx.clubCustomTrainingGroup.findFirst.mockResolvedValue(null);
  await expect(moveTrainingGroupToCoachGroup("club", "blue", "new", "old")).rejects.toMatchObject({ status: 404 });
  expect(tx.clubCustomTrainingGroup.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "blue", clubId: "club" } }));
  expect(tx.clubCustomTrainingGroup.update).not.toHaveBeenCalled();
});

it("rejects a target coach group from another club", async () => {
  tx.coachGroup.findFirst.mockResolvedValue(null);
  await expect(moveTrainingGroupToCoachGroup("club", "blue", "foreign", "old")).rejects.toMatchObject({ status: 404 });
  expect(tx.coachGroup.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "foreign", clubId: "club" } }));
  expect(tx.clubCustomTrainingGroup.update).not.toHaveBeenCalled();
});

it("does not write when the group is already in the target", async () => {
  tx.clubCustomTrainingGroup.findFirst.mockResolvedValue({ id: "blue", coachGroupId: "new" });
  await expect(moveTrainingGroupToCoachGroup("club", "blue", "new", "old")).resolves.toMatchObject({ moved: false });
  expect(tx.clubCustomTrainingGroup.update).not.toHaveBeenCalled();
});

it("refuses when another admin already moved the training group", async () => {
  tx.clubCustomTrainingGroup.findFirst.mockResolvedValue({ id: "blue", coachGroupId: "other" });
  await expect(moveTrainingGroupToCoachGroup("club", "blue", null, "old")).rejects.toMatchObject({ status: 409, code: "already_moved" });
  expect(tx.clubCustomTrainingGroup.update).not.toHaveBeenCalled();
});

it("moves a training group from the club level when that is the expected source", async () => {
  tx.clubCustomTrainingGroup.findFirst.mockResolvedValue({ id: "blue", coachGroupId: null });
  await expect(moveTrainingGroupToCoachGroup("club", "blue", "new", null)).resolves.toMatchObject({ moved: true });
});

it("marks a training group that another admin deleted, so the panel can drop it", async () => {
  tx.clubCustomTrainingGroup.findFirst.mockResolvedValue(null);
  await expect(moveTrainingGroupToCoachGroup("club", "blue", "new", "old")).rejects.toMatchObject({ status: 404, code: "training_group_missing" });
});

it("does not mark a missing target coach group as a deleted training group", async () => {
  tx.coachGroup.findFirst.mockResolvedValue(null);
  const error = await moveTrainingGroupToCoachGroup("club", "blue", "new", "old").catch((e) => e);
  expect(error).toMatchObject({ status: 404 });
  expect(error.code).toBeUndefined();
});
