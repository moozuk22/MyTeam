import { publishTrainingGroupsChanged } from "@/lib/trainingGroupEvents";
import { canAccessTrainingClub } from "@/lib/exercise/access";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { hasTrustedOrigin } from "@/lib/requestOrigin";
import { CONCURRENT_CHANGE_ERROR, isConcurrentChangeError } from "@/lib/concurrentChange";
import { moveTrainingGroupToCoachGroup, TrainingGroupMoveError } from "@/lib/trainingGroupMove";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TARGET_DELETED_ERROR = "Групата за треньори вече не съществува. Изберете друга група.";

const isCoachGroupIdOrNull = (value: unknown): value is string | null =>
  value === null || (typeof value === "string" && UUID_REGEX.test(value));

// Moves a training group to another coach group (or to the club level) and keeps all its history.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; groupId: string }> },
) {
  const token = request.cookies.get("admin_session")?.value;
  const session = token ? await verifyAdminToken(token) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.roles.includes("admin")) {
    return NextResponse.json({ error: "Само администратор може да премества тренировъчни групи." }, { status: 403 });
  }
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Невалиден източник на заявката." }, { status: 403 });

  const { id: clubId, groupId } = await params;
  if (!UUID_REGEX.test(clubId) || !UUID_REGEX.test(groupId)) {
    return NextResponse.json({ error: "Тренировъчната група не е намерена." }, { status: 404 });
  }
  if (!canAccessTrainingClub(session, clubId)) return NextResponse.json({ error: "Нямате достъп до този клуб." }, { status: 403 });
  const body = await request.json().catch(() => null) as { coachGroupId?: unknown; fromCoachGroupId?: unknown } | null;
  const target = body?.coachGroupId;
  const source = body?.fromCoachGroupId;
  if (!isCoachGroupIdOrNull(target)) {
    return NextResponse.json({ error: "Изберете група за треньори или „Без група за треньори“." }, { status: 400 });
  }
  // The coach group that the screen shows for the training group. It must still be correct.
  if (!isCoachGroupIdOrNull(source)) {
    return NextResponse.json({ error: "Липсва текущата група за треньори. Отворете прозореца отново." }, { status: 400 });
  }

  try {
    const result = await moveTrainingGroupToCoachGroup(clubId, groupId, target, source);
    if (result.moved) publishTrainingGroupsChanged(clubId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TrainingGroupMoveError) {
      return NextResponse.json(error.code ? { error: error.message, code: error.code } : { error: error.message }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      // The target coach group was deleted after the check in the transaction.
      return NextResponse.json({ error: TARGET_DELETED_ERROR, code: "target_missing" }, { status: 409 });
    }
    if (isConcurrentChangeError(error)) {
      return NextResponse.json({ error: CONCURRENT_CHANGE_ERROR }, { status: 409 });
    }
    console.error("Training group move error", error);
    return NextResponse.json({ error: "Грешка при преместване на групата." }, { status: 500 });
  }
}
