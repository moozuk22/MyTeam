import { NextRequest, NextResponse } from "next/server";
import { listBugReports, parseBugReportListFilters } from "@/lib/bugReportAdmin";
import { requirePlatformAdmin } from "./auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const denied = await requirePlatformAdmin(request);
  if (denied) return denied;

  try {
    const result = await listBugReports(parseBugReportListFilters(request.nextUrl.searchParams));
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Bug report list error:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Сигналите не бяха заредени." }, { status: 500 });
  }
}
