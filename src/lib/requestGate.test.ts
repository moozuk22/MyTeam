import { expect, it } from "vitest";
import { createRequestGate } from "./requestGate";

it("lets only the latest request for the same scope update the page", () => {
  const gate = createRequestGate();
  const first = gate.start("club-a");
  const second = gate.start("club-a");
  expect(first.isCurrent("club-a")).toBe(false);
  expect(second.isCurrent("club-a")).toBe(true);
  // The user switched to another club after the request started.
  expect(second.isCurrent("club-b")).toBe(false);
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
