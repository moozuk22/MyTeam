import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { isBugReportId } from "@/lib/bugReportAdmin";
import type { ClubBugReportScope } from "@/lib/clubBugReports";
import { prisma } from "@/lib/db";

/**
 * Admins and coaches can read the reports of the club page they open. The group must belong to
 * the club, so a group ID from another club does not show its reports.
 */
export async function resolveClubBugReportScope(
  request: NextRequest,
  clubId: string,
  rawCoachGroupId: unknown,
): Promise<{ scope: ClubBugReportScope } | { denied: NextResponse }> {
  const token = request.cookies.get("admin_session")?.value;
  const session = token ? await verifyAdminToken(token) : null;
  if (!session) return { denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!session.roles.includes("admin") && !session.roles.includes("coach")) {
    return { denied: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  const coachGroupId = typeof rawCoachGroupId === "string" && rawCoachGroupId.trim() ? rawCoachGroupId.trim() : null;
  if (!isBugReportId(clubId) || (coachGroupId !== null && !isBugReportId(coachGroupId))) {
    return { denied: NextResponse.json({ error: "Клубът не е намерен." }, { status: 404 }) };
  }

  const found = coachGroupId
    ? await prisma.coachGroup.findFirst({ where: { id: coachGroupId, clubId }, select: { id: true } })
    : await prisma.club.findUnique({ where: { id: clubId }, select: { id: true } });
  if (!found) {
    return { denied: NextResponse.json({ error: coachGroupId ? "Групата не е намерена." : "Клубът не е намерен." }, { status: 404 }) };
  }
  return { scope: { clubId, coachGroupId } };
}
