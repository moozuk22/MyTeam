import {
  Prisma,
  type BugReportKind,
  type BugReportPriority,
  type BugReportReporter,
  type BugReportStatus,
  type BugReportTopic,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  BUG_REPORT_ADMIN_NOTE_MAX,
  BUG_REPORT_ALL_TOPICS,
  BUG_REPORT_CLUB_MESSAGE_MAX,
  BUG_REPORT_KIND_LABELS,
  BUG_REPORT_PAGE_SIZE,
  BUG_REPORT_PRIORITIES,
  BUG_REPORT_REPORTER_LABELS,
  BUG_REPORT_STATUSES,
} from "@/lib/bugReportOptions";
import { BugReportError } from "@/lib/bugReports";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGE = 10_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export type BugReportListFilters = {
  status: BugReportStatus | null;
  kind: BugReportKind | null;
  topic: BugReportTopic | null;
  reporter: BugReportReporter | null;
  /** "none" shows reports without a priority. */
  priority: BugReportPriority | "none" | null;
  clubId: string | null;
  /** Sofia calendar days (yyyy-mm-dd). Both ends are included. */
  from: string | null;
  to: string | null;
  sort: "newest" | "priority";
  page: number;
};

const SOFIA_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function sofiaOffsetMs(instant: number) {
  const part = Object.fromEntries(SOFIA_PARTS.formatToParts(new Date(instant)).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - Math.floor(instant / 1000) * 1000;
}

/** The UTC instant when a calendar day starts in Sofia. */
export function sofiaDayStart(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const wallClock = Date.UTC(year, month - 1, day);
  const first = wallClock - sofiaOffsetMs(wallClock);
  // Check again with the offset at the result, for days when the clock changes.
  return new Date(wallClock - sofiaOffsetMs(first));
}

function isoDateOrNull(value: string | null) {
  if (!value || !ISO_DATE.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function isStatus(value: unknown): value is BugReportStatus {
  return typeof value === "string" && (BUG_REPORT_STATUSES as string[]).includes(value);
}

function isKind(value: unknown): value is BugReportKind {
  return typeof value === "string" && Object.hasOwn(BUG_REPORT_KIND_LABELS, value);
}

function isTopic(value: unknown): value is BugReportTopic {
  return typeof value === "string" && (BUG_REPORT_ALL_TOPICS as string[]).includes(value);
}

function isReporter(value: unknown): value is BugReportReporter {
  return typeof value === "string" && Object.hasOwn(BUG_REPORT_REPORTER_LABELS, value);
}

function isPriority(value: unknown): value is BugReportPriority {
  return typeof value === "string" && (BUG_REPORT_PRIORITIES as string[]).includes(value);
}

export function isBugReportId(value: string) {
  return UUID_PATTERN.test(value);
}

/** Unknown or empty values mean "no filter". A bad page number goes to page 1. */
export function parseBugReportListFilters(params: URLSearchParams): BugReportListFilters {
  const status = params.get("status");
  const kind = params.get("kind");
  const topic = params.get("topic");
  const reporter = params.get("reporter");
  const priority = params.get("priority");
  const clubId = params.get("clubId")?.trim() ?? "";
  const page = Number(params.get("page"));
  return {
    status: isStatus(status) ? status : null,
    kind: isKind(kind) ? kind : null,
    topic: isTopic(topic) ? topic : null,
    reporter: isReporter(reporter) ? reporter : null,
    priority: priority === "none" || isPriority(priority) ? priority : null,
    clubId: UUID_PATTERN.test(clubId) ? clubId : null,
    from: isoDateOrNull(params.get("from")),
    to: isoDateOrNull(params.get("to")),
    sort: params.get("sort") === "priority" ? "priority" : "newest",
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

const reportSelect = {
  id: true,
  reporterType: true,
  playerId: true,
  playerName: true,
  clubId: true,
  clubName: true,
  coachGroupId: true,
  coachGroupName: true,
  kind: true,
  topic: true,
  description: true,
  pageUrl: true,
  userAgent: true,
  viewport: true,
  status: true,
  priority: true,
  adminNote: true,
  clubMessage: true,
  clubResolvedAt: true,
  createdAt: true,
  updatedAt: true,
  images: {
    select: { id: true, imageUrl: true, position: true },
    orderBy: { position: "asc" },
  },
} satisfies Prisma.BugReportSelect;

export type AdminBugReport = Prisma.BugReportGetPayload<{ select: typeof reportSelect }>;

export function bugReportWhere(filters: Omit<BugReportListFilters, "status" | "sort" | "page">): Prisma.BugReportWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  if (filters.from) createdAt.gte = sofiaDayStart(filters.from);
  if (filters.to) createdAt.lt = sofiaDayStart(new Date(Date.parse(`${filters.to}T00:00:00.000Z`) + DAY_MS).toISOString().slice(0, 10));
  return {
    ...(filters.kind ? { kind: filters.kind } : {}),
    ...(filters.topic ? { topic: filters.topic } : {}),
    ...(filters.reporter ? { reporterType: filters.reporter } : {}),
    ...(filters.priority ? { priority: filters.priority === "none" ? null : filters.priority } : {}),
    ...(filters.clubId ? { clubId: filters.clubId } : {}),
    ...(filters.from || filters.to ? { createdAt } : {}),
  };
}

export async function listBugReports(filters: BugReportListFilters) {
  const scope = bugReportWhere(filters);
  const where: Prisma.BugReportWhereInput = filters.status ? { ...scope, status: filters.status } : scope;
  const pageSize = BUG_REPORT_PAGE_SIZE;
  const orderBy: Prisma.BugReportOrderByWithRelationInput[] = filters.sort === "priority"
    ? [{ priority: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }, { id: "desc" }]
    : [{ createdAt: "desc" }, { id: "desc" }];

  const [items, total, groups] = await Promise.all([
    prisma.bugReport.findMany({ where, select: reportSelect, orderBy, skip: (filters.page - 1) * pageSize, take: pageSize }),
    prisma.bugReport.count({ where }),
    // The status tabs show counts for the other filters, not for the selected status.
    prisma.bugReport.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
  ]);

  const statusCounts = Object.fromEntries(BUG_REPORT_STATUSES.map((status) => [status, 0])) as Record<BugReportStatus, number>;
  for (const group of groups) statusCounts[group.status] = group._count._all;

  // A second batch keeps the number of parallel queries for one request small.
  const facets = await bugReportFacets(filters);

  return { items, total, page: filters.page, pageSize, statusCounts, facets };
}

/** Report counts for one filter. `all` counts every value of that filter, also empty ones. */
export type BugReportFacet = { all: number; values: Record<string, number> };

export type BugReportFacets = {
  kind: BugReportFacet;
  topic: BugReportFacet;
  reporter: BugReportFacet;
  /** "none" counts reports without a priority. */
  priority: BugReportFacet;
  /** Keys are club IDs. */
  club: BugReportFacet;
};

type FacetKey = "kind" | "topic" | "reporter" | "priority" | "clubId";

/**
 * Counts for each filter option. Each count uses the selected status and every other filter,
 * but not the filter it belongs to. It shows how many reports that option gives.
 */
export async function bugReportFacets(filters: BugReportListFilters): Promise<BugReportFacets> {
  const whereWithout = (key: FacetKey): Prisma.BugReportWhereInput => {
    const scope = bugReportWhere({ ...filters, [key]: null });
    return filters.status ? { ...scope, status: filters.status } : scope;
  };

  const [kinds, topics, reporters, priorities, clubs] = await Promise.all([
    prisma.bugReport.groupBy({ by: ["kind"], where: whereWithout("kind"), _count: { _all: true } }),
    prisma.bugReport.groupBy({ by: ["topic"], where: whereWithout("topic"), _count: { _all: true } }),
    prisma.bugReport.groupBy({ by: ["reporterType"], where: whereWithout("reporter"), _count: { _all: true } }),
    prisma.bugReport.groupBy({ by: ["priority"], where: whereWithout("priority"), _count: { _all: true } }),
    prisma.bugReport.groupBy({ by: ["clubId"], where: whereWithout("clubId"), _count: { _all: true } }),
  ]);

  const facet = <T>(groups: Array<T & { _count: { _all: number } }>, value: (group: T) => string | null): BugReportFacet => {
    const result: BugReportFacet = { all: 0, values: {} };
    for (const group of groups) {
      result.all += group._count._all;
      const key = value(group);
      if (key) result.values[key] = (result.values[key] ?? 0) + group._count._all;
    }
    return result;
  };

  return {
    kind: facet(kinds, (group) => group.kind),
    topic: facet(topics, (group) => group.topic),
    reporter: facet(reporters, (group) => group.reporterType),
    priority: facet(priorities, (group) => group.priority ?? "none"),
    club: facet(clubs, (group) => group.clubId),
  };
}

/** Clubs that have reports, with their current names, for the club filter. */
/** Every club, for the club field when an admin adds a report. */
export async function listAllClubsForBugReports() {
  return prisma.club.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
}

export async function listBugReportClubs() {
  const groups = await prisma.bugReport.groupBy({ by: ["clubId"], where: { clubId: { not: null } } });
  const ids = groups.map((group) => group.clubId).filter((id): id is string => !!id);
  if (ids.length === 0) return [];
  return prisma.club.findMany({ where: { id: { in: ids } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}

export type BugReportUpdate = {
  status?: BugReportStatus;
  /**
   * The status that the admin saw when the change started. When another person changed the status
   * after that, the save gives 409 and does not overwrite their change.
   */
  expectedStatus?: BugReportStatus;
  priority?: BugReportPriority | null;
  adminNote?: string | null;
  /** The club sees this message. The admin note stays internal. */
  clubMessage?: string | null;
};

export function parseBugReportUpdate(body: unknown): BugReportUpdate {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new BugReportError("Невалидни данни.", 400);
  }
  const input = body as Record<string, unknown>;
  const update: BugReportUpdate = {};

  if ("status" in input) {
    if (!isStatus(input.status)) throw new BugReportError("Невалиден статус.", 400);
    update.status = input.status;
  }
  if ("expectedStatus" in input) {
    if (!isStatus(input.expectedStatus)) throw new BugReportError("Невалиден статус.", 400);
    update.expectedStatus = input.expectedStatus;
  }
  if ("priority" in input) {
    if (input.priority !== null && !isPriority(input.priority)) throw new BugReportError("Невалиден приоритет.", 400);
    update.priority = input.priority;
  }
  if ("adminNote" in input) {
    if (input.adminNote !== null && typeof input.adminNote !== "string") {
      throw new BugReportError("Невалидна бележка.", 400);
    }
    const note = typeof input.adminNote === "string" ? input.adminNote.trim() : "";
    if (note.length > BUG_REPORT_ADMIN_NOTE_MAX) {
      throw new BugReportError(`Бележката може да е до ${BUG_REPORT_ADMIN_NOTE_MAX} символа.`, 400);
    }
    update.adminNote = note || null;
  }
  if ("clubMessage" in input) {
    if (input.clubMessage !== null && typeof input.clubMessage !== "string") {
      throw new BugReportError("Невалидно съобщение.", 400);
    }
    const message = typeof input.clubMessage === "string" ? input.clubMessage.trim() : "";
    if (message.length > BUG_REPORT_CLUB_MESSAGE_MAX) {
      throw new BugReportError(`Съобщението може да е до ${BUG_REPORT_CLUB_MESSAGE_MAX} символа.`, 400);
    }
    update.clubMessage = message || null;
  }
  if (
    update.status === undefined &&
    update.priority === undefined &&
    update.adminNote === undefined &&
    update.clubMessage === undefined
  ) {
    throw new BugReportError("Няма промени.", 400);
  }
  return update;
}

/**
 * Saves an admin change. Only the fields in `update` change, so a save of a note does not
 * overwrite a status that another person set.
 *
 * The status changes with a conditional update, which locks the row:
 * - `resolvedNow` is true only for the save that changes the status to "resolved". Two admins
 *   who save "resolved" at the same time do not both get it (the reporter gets one push).
 * - With `expectedStatus`, the status changes only from that status. Otherwise the save gives 409.
 * - `clubResolvedAt` is cleared only when the status really changes to a status other than "resolved".
 */
export async function updateBugReport(id: string, update: BugReportUpdate): Promise<{ report: AdminBugReport; resolvedNow: boolean; notifiedClubId: string | null }> {
  const { expectedStatus, ...fields } = update;
  // The admin did not change the status. Do not write it.
  const status = fields.status !== undefined && fields.status !== expectedStatus ? fields.status : undefined;
  delete fields.status;
  try {
    if (status === undefined) {
      return { report: await prisma.bugReport.update({ where: { id }, data: fields, select: reportSelect }), resolvedNow: false, notifiedClubId: null };
    }
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.bugReport.updateMany({
        where: { id, status: expectedStatus ?? { not: status } },
        // "Resolved by the club" is true only while the report stays resolved. Another status,
        // for example "club_issue" again, makes the report active for the club again.
        data: status === "resolved" ? { status } : { status, clubResolvedAt: null },
      });
      if (count === 0) {
        const current = await tx.bugReport.findUnique({ where: { id }, select: { status: true } });
        if (!current) throw new BugReportError("Сигналът не е намерен.", 404);
        // Another person set the same status first. That is not a conflict.
        if (current.status !== status) {
          throw new BugReportError("Друг човек промени статуса на сигнала. Затворете сигнала и го отворете отново.", 409);
        }
      }
      const report = await tx.bugReport.update({ where: { id }, data: fields, select: reportSelect });
      const notifiedClubId = status === "club_issue" && count === 1 ? report.clubId : null;
      if (notifiedClubId) {
        const query = new URLSearchParams({ clubId: notifiedClubId });
        if (report.coachGroupId) query.set("coachGroupId", report.coachGroupId);
        await tx.adminNotification.create({
          data: {
            clubId: notifiedClubId,
            coachGroupId: report.coachGroupId,
            type: "bug_report_assigned",
            title: "Нов сигнал за клуба",
            body: "Отворете „Сигнали от екипа“, за да видите сигнала.",
            url: `/admin/members?${query}`,
          },
        });
      }
      return { report, resolvedNow: status === "resolved" && count === 1, notifiedClubId };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new BugReportError("Сигналът не е намерен.", 404);
    }
    throw error;
  }
}
