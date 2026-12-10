import { afterEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  clearAllRateLimits,
  peekRateLimit,
  resetRateLimit,
} from "./rateLimit";

afterEach(() => {
  clearAllRateLimits();
});

describe("checkRateLimit", () => {
  it("allows calls up to the limit and blocks the next one", () => {
    const now = 1_000;
    for (let i = 0; i < 3; i += 1) {
      expect(checkRateLimit("k", 3, 1000, now).allowed).toBe(true);
    }
    const blocked = checkRateLimit("k", 3, 1000, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("reports the remaining budget", () => {
    const now = 0;
    expect(checkRateLimit("k", 5, 1000, now).remaining).toBe(4);
    expect(checkRateLimit("k", 5, 1000, now).remaining).toBe(3);
  });

  it("resets after the window passes", () => {
    const start = 0;
    expect(checkRateLimit("k", 1, 1000, start).allowed).toBe(true);
    expect(checkRateLimit("k", 1, 1000, start + 500).allowed).toBe(false);
    expect(checkRateLimit("k", 1, 1000, start + 1000).allowed).toBe(true);
  });

  it("keeps separate counters per key", () => {
    const now = 0;
    expect(checkRateLimit("a", 1, 1000, now).allowed).toBe(true);
    expect(checkRateLimit("b", 1, 1000, now).allowed).toBe(true);
    expect(checkRateLimit("a", 1, 1000, now).allowed).toBe(false);
  });
});

describe("peekRateLimit", () => {
  it("does not count an event", () => {
    const now = 0;
    checkRateLimit("k", 2, 1000, now);
    expect(peekRateLimit("k", 2, now).allowed).toBe(true);
    expect(peekRateLimit("k", 2, now).allowed).toBe(true);
    // Still only one real event counted, so one more check is allowed.
    expect(checkRateLimit("k", 2, 1000, now).allowed).toBe(true);
    expect(checkRateLimit("k", 2, 1000, now).allowed).toBe(false);
  });

  it("reports blocked once the limit is reached", () => {
    const now = 0;
    checkRateLimit("k", 1, 1000, now);
    expect(peekRateLimit("k", 1, now).allowed).toBe(false);
  });

  it("is allowed again after the window passes", () => {
    const now = 0;
    checkRateLimit("k", 1, 1000, now);
    expect(peekRateLimit("k", 1, now + 1000).allowed).toBe(true);
  });
});

describe("resetRateLimit", () => {
  it("clears a counter so the key is allowed again", () => {
    const now = 0;
    checkRateLimit("k", 1, 1000, now);
    expect(checkRateLimit("k", 1, 1000, now).allowed).toBe(false);
    resetRateLimit("k");
    expect(checkRateLimit("k", 1, 1000, now).allowed).toBe(true);
  });
});
