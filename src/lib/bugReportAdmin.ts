import { Prisma, type BugReportKind, type BugReportStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  BUG_REPORT_ADMIN_NOTE_MAX,
  BUG_REPORT_KIND_LABELS,
  BUG_REPORT_PAGE_SIZE,
  BUG_REPORT_STATUSES,
} from "@/lib/bugReportOptions";
import { BugReportError } from "@/lib/bugReports";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGE = 10_000;

export type BugReportListFilters = {
  status: BugReportStatus | null;
  kind: BugReportKind | null;
  clubId: string | null;
  page: number;
};

function isStatus(value: unknown): value is BugReportStatus {
  return typeof value === "string" && (BUG_REPORT_STATUSES as string[]).includes(value);
}

function isKind(value: unknown): value is BugReportKind {
  return typeof value === "string" && value in BUG_REPORT_KIND_LABELS;
}

export function isBugReportId(value: string) {
  return UUID_PATTERN.test(value);
}

/** Unknown or empty values mean "no filter". A bad page number goes to page 1. */
export function parseBugReportListFilters(params: URLSearchParams): BugReportListFilters {
  const status = params.get("status");
  const kind = params.get("kind");
  const clubId = params.get("clubId")?.trim() ?? "";
  const page = Number(params.get("page"));
  return {
    status: isStatus(status) ? status : null,
    kind: isKind(kind) ? kind : null,
    clubId: UUID_PATTERN.test(clubId) ? clubId : null,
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
  adminNote: true,
  createdAt: true,
  updatedAt: true,
  images: {
    select: { id: true, imageUrl: true, position: true },
    orderBy: { position: "asc" },
  },
} satisfies Prisma.BugReportSelect;

export type AdminBugReport = Prisma.BugReportGetPayload<{ select: typeof reportSelect }>;

export async function listBugReports(filters: BugReportListFilters) {
  const scope: Prisma.BugReportWhereInput = {
    ...(filters.kind ? { kind: filters.kind } : {}),
    ...(filters.clubId ? { clubId: filters.clubId } : {}),
  };
  const where: Prisma.BugReportWhereInput = filters.status ? { ...scope, status: filters.status } : scope;
  const pageSize = BUG_REPORT_PAGE_SIZE;

  const [items, total, groups] = await Promise.all([
    prisma.bugReport.findMany({
      where,
      select: reportSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (filters.page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.bugReport.count({ where }),
    // The status tabs show counts for the other filters, not for the selected status.
    prisma.bugReport.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
  ]);

  const statusCounts = Object.fromEntries(BUG_REPORT_STATUSES.map((status) => [status, 0])) as Record<BugReportStatus, number>;
  for (const group of groups) statusCounts[group.status] = group._count._all;

  return { items, total, page: filters.page, pageSize, statusCounts };
}

export type BugReportUpdate = { status?: BugReportStatus; adminNote?: string | null };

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
  if (update.status === undefined && update.adminNote === undefined) {
    throw new BugReportError("Няма промени.", 400);
  }
  return update;
}

export async function updateBugReport(id: string, update: BugReportUpdate): Promise<AdminBugReport> {
  try {
    return await prisma.bugReport.update({ where: { id }, data: update, select: reportSelect });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new BugReportError("Сигналът не е намерен.", 404);
    }
    throw error;
  }
}
