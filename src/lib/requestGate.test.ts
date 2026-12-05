import { expect, it } from "vitest";
import { createRequestGate } from "./requestGate";

it("ignores a late response when a newer response was already applied", () => {
  const gate = createRequestGate();
  const first = gate.start("club-a");
  const second = gate.start("club-a");
  expect(second.apply("club-a")).toBe(true);
  expect(first.apply("club-a")).toBe(false);
});

it("applies an earlier response when a newer request fails or is aborted", () => {
  const gate = createRequestGate();
  // The reload after a move, then a live update that fails and never applies.
  const afterMove = gate.start("club-a");
  gate.start("club-a", { background: true });
  expect(afterMove.apply("club-a")).toBe(true);
});

it("ignores a response for a club or view that the user left", () => {
  const gate = createRequestGate();
  const request = gate.start("club-a");
  expect(request.apply("club-b")).toBe(false);
});

it("aborts only an earlier background request, never a request that a user action waits for", () => {
  const gate = createRequestGate();
  const action = gate.start("club-a");
  const background = gate.start("club-a", { background: true });
  expect(action.signal).toBeUndefined();
  expect(background.signal?.aborted).toBe(false);
  const nextBackground = gate.start("club-a", { background: true });
  expect(background.signal?.aborted).toBe(true);
  expect(nextBackground.signal?.aborted).toBe(false);
  gate.start("club-a");
  expect(nextBackground.signal?.aborted).toBe(false);
});
