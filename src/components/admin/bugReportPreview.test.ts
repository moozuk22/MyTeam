import { describe, expect, it } from "vitest";
import { bugReportPreview, bugReportSender } from "./bugReportPreview";

describe("bug report notification preview", () => {
  it("keeps short descriptions and truncates long ones at 160 characters", () => {
    expect(bugReportPreview("  Проблем\n с   графика ")).toBe("Проблем с графика");
    expect(bugReportPreview("а".repeat(160))).toBe("а".repeat(160));
    expect(bugReportPreview("а".repeat(161))).toBe(`${"а".repeat(160)}…`);
    expect(bugReportPreview("😀".repeat(161))).toBe(`${"😀".repeat(160)}…`);
  });
  it("identifies member reports without assuming a parent identity was recorded", () => {
    expect(bugReportSender({ reporterType: "player", playerName: "Иван", coachGroupName: null })).toBe("Родител / състезател: Иван");
    expect(bugReportSender({ reporterType: "coach", playerName: null, coachGroupName: "2015" })).toBe("Треньор: 2015");
    expect(bugReportSender({ reporterType: "admin", playerName: null, coachGroupName: null })).toBe("Админ");
  });
});
