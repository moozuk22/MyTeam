import { NextRequest, NextResponse } from "next/server";
import { countClubBugReports, listClubBugReports, parseClubBugReportPage } from "@/lib/clubBugReports";
import { resolveClubBugReportScope } from "./access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `view=count` gives only the counts, for the button on the club page. `page` starts at 1. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const searchParams = request.nextUrl.searchParams;
  const access = await resolveClubBugReportScope(request, id, searchParams.get("coachGroupId"));
  if ("denied" in access) return access.denied;

  const view = searchParams.get("view");
  try {
    if (view === "count") {
      const counts = await countClubBugReports(access.scope);
      return NextResponse.json({ counts }, { headers: { "Cache-Control": "no-store" } });
    }
    const result = await listClubBugReports(
      access.scope,
      view === "resolved" ? "resolved" : "active",
      parseClubBugReportPage(searchParams.get("page")),
    );
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Club bug report list error:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Сигналите не бяха заредени." }, { status: 500 });
  }
}
