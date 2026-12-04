import { Children, isValidElement, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import ActiveDevicesModal, { ActiveDevicesList } from "./ActiveDevicesModal";

const mocks = vi.hoisted(() => ({ effects: [] as (() => unknown)[], setState: vi.fn(), section: "players" }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState: (value: unknown) => [value === "players" ? mocks.section : value, mocks.setState],
  useRef: (value: unknown) => ({ current: value }),
  useEffect: (effect: () => unknown) => { mocks.effects.push(effect); },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.effects.length = 0;
  mocks.setState.mockClear();
  mocks.section = "players";
});

it.each(["players", "coaches"] as const)("does not abort or apply a late %s response after switching or closing", async audience => {
  let resolve!: (response: Response) => void;
  let signal: AbortSignal | null | undefined;
  vi.stubGlobal("fetch", vi.fn((_url: string, options: RequestInit) => {
    signal = options.signal;
    return new Promise<Response>((done) => { resolve = done; });
  }));
  ActiveDevicesList({ clubId: "club", audience });
  const cleanup = mocks.effects[0]() as () => void;
  mocks.setState.mockClear();
  cleanup();
  expect(signal?.aborted ?? false).toBe(false);
  resolve(new Response(JSON.stringify({ players: [] })));
  await new Promise((done) => setTimeout(done, 0));
  expect(mocks.setState).not.toHaveBeenCalled();
});

function elements(node: ReactNode): { type: unknown; props: Record<string, unknown> }[] {
  return Children.toArray(node).flatMap(child => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return [];
    return [{ type: child.type, props: child.props }, ...elements(child.props.children)];
  });
}
it.each([false, true])("shows the coach switch only for admins: %s", (isAdmin) => {
  const tree = elements(ActiveDevicesModal({ clubId: "club", onClose: vi.fn(), isAdmin }));
  expect(tree.some(node => node.type === "button" && node.props.children === "Треньори")).toBe(isAdmin);
  expect(tree.find(node => node.type === ActiveDevicesList)?.props.audience).toBe("players");
});
it.each(["players", "coaches"] as const)("fetches the correct endpoint for %s", async audience => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ [audience]: [] }));
  vi.stubGlobal("fetch", fetch);
  ActiveDevicesList({ clubId: "club /", audience });
  mocks.effects[0]();
  await new Promise(done => setTimeout(done, 0));
  expect(fetch).toHaveBeenCalledWith(`/api/admin/members/${audience === "coaches" ? "coach-push-devices" : "push-devices"}?clubId=club%20%2F`, { cache: "no-store" });
});

it.each([false, true])("guards a previously selected coach section when admin access is %s", isAdmin => {
  mocks.section = "coaches";
  const tree = elements(ActiveDevicesModal({ clubId: "club", onClose: vi.fn(), isAdmin }));
  expect(tree.find(node => node.type === ActiveDevicesList)?.props.audience).toBe(isAdmin ? "coaches" : "players");
});
