import { publishTrainingGroupsChanged } from "@/lib/trainingGroupEvents";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { FeeSettingsError, updateClubFees } from "@/lib/clubFees";
import { coachGroupDeleteErrorResponse } from "@/lib/coachGroupDeleteResponse";
import { canAccessTrainingClub } from "@/lib/exercise/access";
import { hasTrustedOrigin } from "@/lib/requestOrigin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(request: NextRequest, params: Promise<{ id: string }>, preview: boolean) {
  const token = request.cookies.get("admin_session")?.value;
  const session = token ? await verifyAdminToken(token) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.roles.some((role) => role === "admin" || role === "coach")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!preview && !hasTrustedOrigin(request)) return NextResponse.json({ error: "Невалиден източник на заявката." }, { status: 403 });
  const { id } = await params;
  if (!canAccessTrainingClub(session, id)) return NextResponse.json({ error: "Нямате достъп до този клуб." }, { status: 403 });
  let deletesCoachGroup = false;
  try {
    const body = preview ? { preview: true } : await request.json();
    deletesCoachGroup = Boolean(body && typeof body === "object" && (body as { deleteGroupId?: unknown }).deleteGroupId);
    const result = await updateClubFees(id, body);
    // A saved coach group delete changes the group lists on other open pages.
    if (deletesCoachGroup && (body as { preview?: unknown }).preview !== true) publishTrainingGroupsChanged(id);
    return NextResponse.json(result);
  } catch (error) {
    // The fee window also deletes a coach group, so it uses the same errors as the coach-groups DELETE route.
    const handled = deletesCoachGroup ? coachGroupDeleteErrorResponse(error, session.roles.includes("admin"), { feeWindow: true }) : null;
    if (handled) return handled;
    if (error instanceof FeeSettingsError) return NextResponse.json({ error: error.message, conflicts: error.conflicts }, { status: error.status });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    console.error("Fee settings error", error);
    return NextResponse.json({ error: "Неуспешно запазване. Обновете данните и опитайте отново." }, { status: 500 });
  }
}
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { return handle(request, params, true); }
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { return handle(request, params, false); }
