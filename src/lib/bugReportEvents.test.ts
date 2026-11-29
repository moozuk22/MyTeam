import { describe, expect, it, vi } from "vitest";
import { publishBugReportChanged, subscribeBugReportEvents } from "./bugReportEvents";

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
