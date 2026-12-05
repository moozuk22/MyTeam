import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { COACH_GROUP_CHANGED_ERROR, FeeSettingsError, coachGroupHasTrainingGroupsCoachMessage, coachGroupHasTrainingGroupsFeeWindowMessage } from "@/lib/clubFees";

import { CONCURRENT_CHANGE_ERROR, isConcurrentChangeError } from "@/lib/concurrentChange";

const TRAINING_GROUP_FK = "club_custom_training_groups_coach_group_id_fkey";

/**
 * The response for an error from a coach group delete (`updateClubFees` with `deleteGroupId`).
 * Both the coach-groups DELETE route and the fee window (`feeWindow`) use it. Returns null for other errors.
 */
export function coachGroupDeleteErrorResponse(error: unknown, isAdmin: boolean, options: { feeWindow?: boolean } = {}): NextResponse | null {
  if (error instanceof FeeSettingsError && error.trainingGroups.length && !isAdmin) {
    // Only an administrator can move training groups, so a coach gets no move list.
    const names = error.trainingGroups.map((group) => group.name);
    return NextResponse.json({ error: coachGroupHasTrainingGroupsCoachMessage(names), conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  if (error instanceof FeeSettingsError && error.trainingGroups.length && options.feeWindow) {
    // The fee window has no move panel: point the administrator to the coach groups dialog.
    const names = error.trainingGroups.map((group) => group.name);
    return NextResponse.json({ error: coachGroupHasTrainingGroupsFeeWindowMessage(names), conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  if (error instanceof FeeSettingsError) {
    return NextResponse.json({ error: error.message, conflicts: error.conflicts, trainingGroups: error.trainingGroups }, { status: error.status });
  }
  // A training group was added to the coach group at the same time (this foreign key only).
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003" && JSON.stringify(error.meta ?? {}).includes(TRAINING_GROUP_FK)) {
    return NextResponse.json({ error: COACH_GROUP_CHANGED_ERROR, conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  // Another foreign key (for example a player moved to a coach group that was deleted at the same
  // time), a deadlock, or a serialization failure: the data changed, so the user tries again.
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
    // Log it: a lasting foreign key problem must not look only like a conflict.
    console.error("Coach group delete: foreign key error", { meta: error.meta ?? null });
    return NextResponse.json({ error: CONCURRENT_CHANGE_ERROR, conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  if (isConcurrentChangeError(error)) {
    return NextResponse.json({ error: CONCURRENT_CHANGE_ERROR, conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  return null;
}
