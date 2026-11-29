import { NextRequest, NextResponse } from "next/server";
import { listBugReportClubs } from "@/lib/bugReportAdmin";
import { requirePlatformAdmin } from "../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Clubs that have reports, for the club filter. */
export async function GET(request: NextRequest) {
  const denied = await requirePlatformAdmin(request);
  if (denied) return denied;

  try {
    const clubs = await listBugReportClubs();
    return NextResponse.json({ clubs }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Bug report clubs error:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Клубовете не бяха заредени." }, { status: 500 });
  }
}
