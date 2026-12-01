import { NextRequest, NextResponse, after } from "next/server";
import { isBugReportId } from "@/lib/bugReportAdmin";
import { publishBugReportChanged } from "@/lib/bugReportEvents";
import { notifyReporterOfResolvedBugReport } from "@/lib/bugReportPush";
import { BugReportError } from "@/lib/bugReports";
import { markClubBugReportDone } from "@/lib/clubBugReports";
import { publishPlayerBugReportChanged } from "@/lib/playerBugReportEvents";
import { hasTrustedOrigin } from "@/lib/requestOrigin";
import { resolveClubBugReportScope } from "../access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The club marks a report as done. Body: `{ "done": true, "coachGroupId": string | null }`. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; reportId: string }> }) {
  if (!hasTrustedOrigin(request, true)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Невалидни данни." }, { status: 400 });
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;

  const { id, reportId } = await params;
  const access = await resolveClubBugReportScope(request, id, input?.coachGroupId);
  if ("denied" in access) return access.denied;

  if (!input || input.done !== true) {
    return NextResponse.json({ error: "Невалидни данни." }, { status: 400 });
  }
  if (!isBugReportId(reportId)) {
    return NextResponse.json({ error: "Сигналът не е намерен." }, { status: 404 });
  }

  try {
    const { report, changed, sharedPlayerId } = await markClubBugReportDone(reportId, access.scope);
    if (changed) {
      if (sharedPlayerId) {
        await publishPlayerBugReportChanged(report.id, access.scope.clubId, sharedPlayerId);
      } else {
        publishBugReportChanged("updated", report.id, access.scope);
      }
      after(() => notifyReporterOfResolvedBugReport(report.id, "club"));
    }
    return NextResponse.json({ report });
  } catch (error) {
    if (error instanceof BugReportError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Club bug report update error:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Промените не бяха запазени. Опитайте отново." }, { status: 500 });
  }
}
