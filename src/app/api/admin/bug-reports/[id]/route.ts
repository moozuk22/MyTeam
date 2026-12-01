import { NextRequest, NextResponse, after } from "next/server";
import { isBugReportId, parseBugReportUpdate, updateBugReport } from "@/lib/bugReportAdmin";
import { BugReportError } from "@/lib/bugReports";
import { publishBugReportChanged } from "@/lib/bugReportEvents";
import { notifyReporterOfResolvedBugReport } from "@/lib/bugReportPush";
import { publishAdminNotificationCreated } from "@/lib/adminNotificationEvents";
import { publishPlayerBugReportChanged } from "@/lib/playerBugReportEvents";
import { hasTrustedOrigin } from "@/lib/requestOrigin";
import { requirePlatformAdmin } from "../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!hasTrustedOrigin(request, true)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const denied = await requirePlatformAdmin(request);
  if (denied) return denied;

  const { id } = await params;
  if (!isBugReportId(id)) {
    return NextResponse.json({ error: "Сигналът не е намерен." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Невалидни данни." }, { status: 400 });
  }

  try {
    const { report, resolvedNow, notifiedClubId } = await updateBugReport(id, parseBugReportUpdate(body));
    if (report.reporterType === "player" && report.clubId && report.playerId && !report.coachGroupId) {
      await publishPlayerBugReportChanged(report.id, report.clubId, report.playerId);
    } else {
      publishBugReportChanged("updated", report.id, { clubId: report.clubId, coachGroupId: report.coachGroupId });
    }
    if (notifiedClubId) publishAdminNotificationCreated(notifiedClubId);
    // Only the change to "resolved" tells the reporter. Another save of a resolved report does not.
    if (resolvedNow) after(() => notifyReporterOfResolvedBugReport(report.id, "myteam"));
    return NextResponse.json({ report });
  } catch (error) {
    if (error instanceof BugReportError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Bug report update error:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Промените не бяха запазени. Опитайте отново." }, { status: 500 });
  }
}
