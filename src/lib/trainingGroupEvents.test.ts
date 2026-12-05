import { describe, expect, it, vi } from "vitest";
import { publishTrainingGroupsChanged, subscribeTrainingGroupEvents } from "./trainingGroupEvents";

describe("training group events", () => {
  it("sends an event only to the pages of the same club until they unsubscribe", () => {
    const first = vi.fn();
    const otherClub = vi.fn();
    const stopFirst = subscribeTrainingGroupEvents("club-1", first);
    const stopOther = subscribeTrainingGroupEvents("club-2", otherClub);

    publishTrainingGroupsChanged("club-1");
    stopFirst();
    publishTrainingGroupsChanged("club-1");

    expect(first.mock.calls.map(([event]) => event)).toEqual([
      { type: "training-groups-changed", timestamp: expect.any(Number) },
    ]);
    expect(otherClub).not.toHaveBeenCalled();
    stopOther();
  });

  it("does not throw when a subscriber fails, and still sends to the others", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const later = vi.fn();
    const stopBad = subscribeTrainingGroupEvents("club-1", () => {
      throw new Error("closed");
    });
    const stopLater = subscribeTrainingGroupEvents("club-1", later);

    expect(() => publishTrainingGroupsChanged("club-1")).not.toThrow();
    expect(later).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalled();
    stopBad();
    stopLater();
    log.mockRestore();
  });
});
