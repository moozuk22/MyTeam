import { describe, expect, it, vi } from "vitest";
import { publishBugReportChanged, subscribeBugReportEvents, subscribeClubBugReportEvents } from "./bugReportEvents";

describe("bug report events", () => {
  it("sends each event to every subscriber until it unsubscribes", () => {
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = subscribeBugReportEvents(first);
    const stopSecond = subscribeBugReportEvents(second);

    publishBugReportChanged("created", "r1");
    stopFirst();
    publishBugReportChanged("updated", "r2");
    stopSecond();
    publishBugReportChanged("updated", "r3");

    expect(first.mock.calls.map(([event]) => event.reportId)).toEqual(["r1"]);
    expect(second.mock.calls.map(([event]) => [event.change, event.reportId])).toEqual([["created", "r1"], ["updated", "r2"]]);
  });

  it("does not throw when a subscriber fails", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const after = vi.fn();
    const stopBad = subscribeBugReportEvents(() => {
      throw new Error("closed");
    });
    const stopAfter = subscribeBugReportEvents(after);

    expect(() => publishBugReportChanged("created", "r1")).not.toThrow();
    expect(after).toHaveBeenCalledOnce();
    stopBad();
    stopAfter();
    log.mockRestore();
  });
});

describe("club bug report events", () => {
  it("sends an update only to the club page of the report scope", () => {
    const group = vi.fn();
    const clubLevel = vi.fn();
    const otherClub = vi.fn();
    const stops = [
      subscribeClubBugReportEvents("club-1", "group-1", group),
      subscribeClubBugReportEvents("club-1", null, clubLevel),
      subscribeClubBugReportEvents("club-2", null, otherClub),
    ];

    publishBugReportChanged("updated", "r1", { clubId: "club-1", coachGroupId: "group-1" });
    publishBugReportChanged("updated", "r2", { clubId: "club-1", coachGroupId: null });
    // A new report and a report without a club do not go to a club page.
    publishBugReportChanged("created", "r3", { clubId: "club-1", coachGroupId: null });
    publishBugReportChanged("updated", "r4", { clubId: null, coachGroupId: null });
    publishBugReportChanged("updated", "r5");

    expect(group.mock.calls.map(([event]) => event)).toEqual([
      { type: "club-bug-report-changed", reportId: "r1", timestamp: expect.any(Number) },
    ]);
    expect(clubLevel.mock.calls.map(([event]) => event.reportId)).toEqual(["r2"]);
    expect(otherClub).not.toHaveBeenCalled();
    stops.forEach((stop) => stop());
  });

  it("stops after unsubscribe and does not throw when a subscriber fails", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const later = vi.fn();
    const stopBad = subscribeClubBugReportEvents("club-1", null, () => {
      throw new Error("closed");
    });
    const stopLater = subscribeClubBugReportEvents("club-1", null, later);

    expect(() => publishBugReportChanged("updated", "r1", { clubId: "club-1", coachGroupId: null })).not.toThrow();
    expect(later).toHaveBeenCalledOnce();
    stopBad();
    stopLater();
    publishBugReportChanged("updated", "r2", { clubId: "club-1", coachGroupId: null });
    expect(later).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
