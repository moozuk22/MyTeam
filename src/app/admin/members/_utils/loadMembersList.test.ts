import { expect, it, vi } from "vitest";
import { createRequestGate } from "@/lib/requestGate";
import { loadMembersList } from "./loadMembersList";

function deferredFetch() {
  const calls: { url: string; signal?: AbortSignal; resolve: (players: unknown[]) => void }[] = [];
  const fetchImpl = vi.fn((url: string, init?: RequestInit) => new Promise<Response>((resolve) => {
    calls.push({ url, signal: init?.signal ?? undefined, resolve: (players) => resolve(new Response(JSON.stringify(players))) });
  }));
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch };
}
const player = (id: string) => ({ id, fullName: id, cards: [] });

it("ignores a late members list for a club that the user left", async () => {
  const { calls, fetchImpl } = deferredFetch();
  const gate = createRequestGate();
  let scope = "club-a|";
  const setMembers = vi.fn();
  const load = loadMembersList({ clubId: "club-a", coachGroupId: "", gate, currentScope: () => scope, setMembers, background: true, fetchImpl });
  scope = "club-b|";
  calls[0].resolve([player("a1")]);
  await load;
  expect(setMembers).not.toHaveBeenCalled();
});

it("does not replace a newer list with an older one, and aborts an older live update", async () => {
  const { calls, fetchImpl } = deferredFetch();
  const gate = createRequestGate();
  const setMembers = vi.fn();
  const options = { clubId: "club-a", coachGroupId: "", gate, currentScope: () => "club-a|", setMembers, background: true, fetchImpl };
  const older = loadMembersList(options);
  const newer = loadMembersList(options);
  expect(calls[0].signal?.aborted).toBe(true);
  calls[1].resolve([player("new")]);
  await newer;
  calls[0].resolve([player("old")]);
  await older;
  expect(setMembers).toHaveBeenCalledTimes(1);
  expect(setMembers.mock.calls[0][0].map((member: { id: string }) => member.id)).toEqual(["new"]);
});

it("loads the list of the club and coach group", async () => {
  const { calls, fetchImpl } = deferredFetch();
  const setMembers = vi.fn();
  const load = loadMembersList({ clubId: "club-a", coachGroupId: "g1", gate: createRequestGate(), currentScope: () => "club-a|g1", setMembers, fetchImpl });
  expect(calls[0].url).toBe("/api/admin/members?clubId=club-a&coachGroupId=g1");
  expect(calls[0].signal).toBeUndefined();
  calls[0].resolve([player("p1")]);
  await load;
  expect(setMembers).toHaveBeenCalledTimes(1);
});
