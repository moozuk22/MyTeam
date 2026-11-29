import { describe, expect, it } from "vitest";
import { bugReportClubHref, formatBugReportDate, isOpenableBugReportPath, lastBugReportPage } from "./bugReportFormat";

describe("bugReportFormat", () => {
  it("formats dates in the Sofia time zone", () => {
    expect(formatBugReportDate("2026-11-29T08:05:00.000Z")).toBe("29.11.2026 10:05");
    expect(formatBugReportDate("2026-07-01T21:30:00.000Z")).toBe("02.07.2026 00:30");
    expect(formatBugReportDate("bad")).toBe("");
  });

  it("builds the club link", () => {
    expect(bugReportClubHref(null, "g")).toBeNull();
    expect(bugReportClubHref("c", null)).toBe("/admin/members?clubId=c");
    expect(bugReportClubHref("c", "g")).toBe("/admin/members?clubId=c&coachGroupId=g");
  });

  it("does not link member paths with a hidden card code", () => {
    expect(isOpenableBugReportPath("/admin/members?clubId=c")).toBe(true);
    expect(isOpenableBugReportPath("/member/[cardCode]/schedule")).toBe(false);
    expect(isOpenableBugReportPath("//evil.example")).toBe(false);
    expect(isOpenableBugReportPath(null)).toBe(false);
  });

  it("finds the last page with reports", () => {
    expect(lastBugReportPage(0, 20)).toBe(1);
    expect(lastBugReportPage(20, 20)).toBe(1);
    expect(lastBugReportPage(21, 20)).toBe(2);
  });
});
