import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { COACH_GROUP_CHANGED_ERROR, FeeSettingsError, coachGroupHasTrainingGroupsCoachMessage } from "@/lib/clubFees";

export const CONCURRENT_CHANGE_ERROR = "Данните се промениха едновременно с друга промяна. Опитайте отново.";

/**
 * The response for an error from a coach group delete (`updateClubFees` with `deleteGroupId`).
 * Both the coach-groups DELETE route and the fee window use it. Returns null for other errors.
 */
export function coachGroupDeleteErrorResponse(error: unknown, isAdmin: boolean): NextResponse | null {
  if (error instanceof FeeSettingsError && error.trainingGroups.length && !isAdmin) {
    // Only an administrator can move training groups, so a coach gets no move list.
    const names = error.trainingGroups.map((group) => group.name);
    return NextResponse.json({ error: coachGroupHasTrainingGroupsCoachMessage(names), conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  if (error instanceof FeeSettingsError) {
    return NextResponse.json({ error: error.message, conflicts: error.conflicts, trainingGroups: error.trainingGroups }, { status: error.status });
  }
  // A training group was added to the coach group at the same time (foreign key).
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
    return NextResponse.json({ error: COACH_GROUP_CHANGED_ERROR, conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  // The serializable transaction conflicted with another change, for example a fee edit.
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    return NextResponse.json({ error: CONCURRENT_CHANGE_ERROR, conflicts: [], trainingGroups: [] }, { status: 409 });
  }
  return null;
}
