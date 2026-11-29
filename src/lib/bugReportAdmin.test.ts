import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
  groupBy: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    bugReport: { findMany: mocks.findMany, count: mocks.count, groupBy: mocks.groupBy, update: mocks.update },
  },
}));
vi.mock("@/lib/cloudinary", () => ({ cloudinary: { uploader: { destroy: vi.fn() } } }));
vi.mock("@/lib/uploadMessageImage", () => ({ uploadMessageImage: vi.fn() }));

import {
  listBugReports,
  parseBugReportListFilters,
  parseBugReportUpdate,
  updateBugReport,
} from "./bugReportAdmin";

const CLUB_ID = "8b1f0f4e-3c55-4d1c-9a43-5a7f2f9c1e10";
const REPORT_ID = "5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findMany.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.groupBy.mockResolvedValue([]);
});

describe("parseBugReportListFilters", () => {
  it("keeps valid filters", () => {
    const filters = parseBugReportListFilters(
      new URLSearchParams({ status: "in_progress", kind: "suggestion", clubId: CLUB_ID, page: "3" }),
    );
    expect(filters).toEqual({ status: "in_progress", kind: "suggestion", clubId: CLUB_ID, page: 3 });
  });

  it("drops unknown values and bad pages", () => {
    for (const page of ["0", "-1", "1.5", "abc", "999999"]) {
      expect(
        parseBugReportListFilters(new URLSearchParams({ status: "done", kind: "x", clubId: "not-a-uuid", page })),
      ).toEqual({ status: null, kind: null, clubId: null, page: 1 });
    }
  });
});

describe("listBugReports", () => {
  it("filters the page by status and counts statuses for the other filters only", async () => {
    mocks.count.mockResolvedValue(45);
    mocks.groupBy.mockResolvedValue([
      { status: "new", _count: { _all: 40 } },
      { status: "resolved", _count: { _all: 5 } },
    ]);

    const result = await listBugReports({ status: "new", kind: "problem", clubId: CLUB_ID, page: 2 });

    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { kind: "problem", clubId: CLUB_ID, status: "new" },
      skip: 20,
      take: 20,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }));
    expect(mocks.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { kind: "problem", clubId: CLUB_ID } }));
    expect(result.statusCounts).toEqual({ new: 40, in_progress: 0, resolved: 5, wont_fix: 0 });
    expect(result).toMatchObject({ total: 45, page: 2, pageSize: 20 });
  });

  it("does not filter when no filter is set", async () => {
    await listBugReports({ status: null, kind: null, clubId: null, page: 1 });
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {}, skip: 0 }));
  });
});

describe("parseBugReportUpdate", () => {
  it("accepts a status and a trimmed note", () => {
    expect(parseBugReportUpdate({ status: "resolved", adminNote: "  оправено  " })).toEqual({
      status: "resolved",
      adminNote: "оправено",
    });
  });

  it("clears an empty note", () => {
    expect(parseBugReportUpdate({ adminNote: "   " })).toEqual({ adminNote: null });
    expect(parseBugReportUpdate({ adminNote: null })).toEqual({ adminNote: null });
  });

  it("rejects bad input", () => {
    expect(() => parseBugReportUpdate(null)).toThrow("Невалидни данни.");
    expect(() => parseBugReportUpdate([])).toThrow("Невалидни данни.");
    expect(() => parseBugReportUpdate({})).toThrow("Няма промени.");
    expect(() => parseBugReportUpdate({ status: "deleted" })).toThrow("Невалиден статус.");
    expect(() => parseBugReportUpdate({ adminNote: 5 })).toThrow("Невалидна бележка.");
    expect(() => parseBugReportUpdate({ adminNote: "a".repeat(2001) })).toThrow("до 2000 символа");
  });
});

describe("updateBugReport", () => {
  it("returns 404 when the report does not exist", async () => {
    mocks.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("missing", { code: "P2025", clientVersion: "test" }),
    );
    await expect(updateBugReport(REPORT_ID, { status: "resolved" })).rejects.toMatchObject({ status: 404 });
  });

  it("saves only the given fields", async () => {
    mocks.update.mockResolvedValue({ id: REPORT_ID });
    await updateBugReport(REPORT_ID, { status: "in_progress" });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: REPORT_ID },
      data: { status: "in_progress" },
    }));
  });
});
