import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const TRAINING_GROUP_ALREADY_MOVED_ERROR =
  "Тренировъчната група вече е преместена от друг администратор. Затворете прозореца, отворете го отново и проверете.";

export class TrainingGroupMoveError extends Error {
  constructor(message: string, public status = 400, public code?: "already_moved" | "training_group_missing" | "target_missing") { super(message); }
}

type MoveDb = {
  clubCustomTrainingGroup: {
    findFirst(args: { where: { id: string; clubId: string }; select: { id: true; coachGroupId: true } }): Promise<{ id: string; coachGroupId: string | null } | null>;
    update(args: { where: { id: string }; data: { coachGroupId: string | null } }): Promise<unknown>;
  };
  coachGroup: {
    findFirst(args: { where: { id: string; clubId: string }; select: { id: true } }): Promise<{ id: string } | null>;
  };
};

/**
 * Moves a training group to another coach group, or to the club level (null).
 * Only the owner changes: players, trainings, attendance, matches and colors
 * use the training group's own ID, so all history stays with the group.
 * The caller gives the coach group it expects the training group to be in, so an
 * out-of-date screen cannot undo a move that another admin made.
 * Serializable, so a concurrent delete of the target coach group cannot miss this move.
 */
export async function moveTrainingGroupToCoachGroup(
  clubId: string,
  trainingGroupId: string,
  targetCoachGroupId: string | null,
  expectedCoachGroupId: string | null,
) {
  return prisma.$transaction(async (client) => {
    const tx = client as unknown as MoveDb;
    const group = await tx.clubCustomTrainingGroup.findFirst({ where: { id: trainingGroupId, clubId }, select: { id: true, coachGroupId: true } });
    if (!group) throw new TrainingGroupMoveError("Тренировъчната група не е намерена.", 404, "training_group_missing");
    // Already in the target: a repeated request (for example after a lost response) changes nothing.
    if (group.coachGroupId === targetCoachGroupId) return { id: group.id, coachGroupId: targetCoachGroupId, moved: false };
    if (group.coachGroupId !== expectedCoachGroupId) throw new TrainingGroupMoveError(TRAINING_GROUP_ALREADY_MOVED_ERROR, 409, "already_moved");
    if (targetCoachGroupId) {
      const target = await tx.coachGroup.findFirst({ where: { id: targetCoachGroupId, clubId }, select: { id: true } });
      if (!target) throw new TrainingGroupMoveError("Групата за треньори не е намерена. Изберете друга група.", 404, "target_missing");
    }
    await tx.clubCustomTrainingGroup.update({ where: { id: group.id }, data: { coachGroupId: targetCoachGroupId } });
    return { id: group.id, coachGroupId: targetCoachGroupId, moved: true };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
