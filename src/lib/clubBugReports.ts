import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BugReportError } from "@/lib/bugReports";

/** Reports on one page of the club dialog. The dialog is small and most coaches use a phone. */
export const CLUB_BUG_REPORT_PAGE_SIZE = 10;
const MAX_PAGE = 10_000;

export type ClubBugReportView = "active" | "resolved";

/**
 * The club page shows reports of one scope. A group view shows the reports of that group.
 * The club-level page shows the reports that have no group.
 */
export type ClubBugReportScope = { clubId: string; coachGroupId: string | null };

/** Only the fields that the club may see. The admin note and the device data stay internal. */
const clubReportSelect = {
  id: true,
  reporterType: true,
  playerName: true,
  coachGroupName: true,
  kind: true,
  topic: true,
  description: true,
  status: true,
  clubMessage: true,
  clubResolvedAt: true,
  createdAt: true,
  images: {
    select: { id: true, imageUrl: true, position: true },
    orderBy: { position: "asc" },
  },
} satisfies Prisma.BugReportSelect;

export type ClubBugReport = Prisma.BugReportGetPayload<{ select: typeof clubReportSelect }>;

function scopeWhere(scope: ClubBugReportScope): Prisma.BugReportWhereInput {
  const { clubId, coachGroupId } = scope;
  if (!coachGroupId) return { clubId, coachGroupId: null };
  return {
    clubId,
    OR: [
      { coachGroupId },
      {
        reporterType: "player",
        coachGroupId: null,
        player: { clubId, coachGroups: { some: { id: coachGroupId, clubId } } },
      },
    ],
  };
}

/** Active: the admin sent the report to the club. Resolved: the club marked it as done. */
export function clubBugReportWhere(scope: ClubBugReportScope, view: ClubBugReportView): Prisma.BugReportWhereInput {
  return view === "active"
    ? { ...scopeWhere(scope), status: "club_issue" }
    : { ...scopeWhere(scope), status: "resolved", clubResolvedAt: { not: null } };
}

export async function countClubBugReports(scope: ClubBugReportScope) {
  const [active, resolved] = await Promise.all([
    prisma.bugReport.count({ where: clubBugReportWhere(scope, "active") }),
    prisma.bugReport.count({ where: clubBugReportWhere(scope, "resolved") }),
  ]);
  return { active, resolved };
}

/** A bad or missing page number goes to page 1. */
export function parseClubBugReportPage(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
}

/** One page of reports. `counts` also gives the total of the view, so the client can show the pages. */
export async function listClubBugReports(scope: ClubBugReportScope, view: ClubBugReportView, page = 1) {
  const pageSize = CLUB_BUG_REPORT_PAGE_SIZE;
  const [items, counts] = await Promise.all([
    prisma.bugReport.findMany({
      where: clubBugReportWhere(scope, view),
      select: clubReportSelect,
      orderBy: view === "active" ? [{ createdAt: "desc" }, { id: "desc" }] : [{ clubResolvedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    countClubBugReports(scope),
  ]);
  return { items, counts, page, pageSize };
}

/**
 * The club marks an active report as done. The update checks the scope and the status in one
 * statement, so two coaches who press the button at the same time do not both change it.
 */
export async function markClubBugReportDone(id: string, scope: ClubBugReportScope): Promise<{ report: ClubBugReport; changed: boolean; sharedPlayerId?: string | null }> {
  const { count } = await prisma.bugReport.updateMany({
    where: { id, ...clubBugReportWhere(scope, "active") },
    data: { status: "resolved", clubResolvedAt: new Date() },
  });
  const saved = await prisma.bugReport.findFirst({
    where: { id, ...(count === 0 ? scopeWhere(scope) : { clubId: scope.clubId }) },
    select: { ...clubReportSelect, playerId: true, coachGroupId: true },
  });
  if (!saved) throw new BugReportError("Сигналът не е намерен.", 404);
  const { playerId, coachGroupId, ...report } = saved;
  if (count === 0) {
    // A second press, or another coach, marked it first. The result is the same.
    if (report.status === "resolved" && report.clubResolvedAt) return { report, changed: false };
    throw new BugReportError("Сигналът вече не е за клуба. Обновете списъка.", 409);
  }
  const sharedPlayerId = report.reporterType === "player" && !coachGroupId ? playerId : null;
  return { report, changed: true, sharedPlayerId };
}
