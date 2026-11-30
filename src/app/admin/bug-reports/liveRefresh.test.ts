import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveListRefresher, type LiveEvents } from "./liveRefresh";

type State = { page: number };

function setup() {
  const page = { loading: false, state: { page: 1 } as State };
  const requests: Array<{ state: State; signal: AbortSignal; resolve: (body: string | null) => void }> = [];
  const applied: Array<{ body: string; state: State; events: LiveEvents }> = [];
  const refresher = createLiveListRefresher<State, string>({
    snapshot: () => ({ key: String(page.state.page), state: page.state }),
    isLoading: () => page.loading,
    load: (state, signal) =>
      new Promise((resolve, reject) => {
        requests.push({ state, signal, resolve });
        signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
    apply: (body, state, events) => applied.push({ body, state, events }),
  });
  return { page, requests, applied, refresher };
}

describe("live list refresh", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends one request for several events in a short time", async () => {
    const { requests, applied, refresher } = setup();
    refresher.add({ created: true, forList: true });
    refresher.add({ created: false, forList: true });
    await vi.advanceTimersByTimeAsync(300);
    expect(requests).toHaveLength(1);
    requests[0].resolve("list");
    await vi.advanceTimersByTimeAsync(0);
    expect(applied).toEqual([{ body: "list", state: { page: 1 }, events: { created: 1, listChanges: 2 } }]);
  });

  it("keeps an event that comes while the page loads, and refreshes after the load", async () => {
    const { page, requests, applied, refresher } = setup();
    // A filter change started a load. A new report comes before that load ends.
    page.loading = true;
    refresher.add({ created: true, forList: true });
    await vi.advanceTimersByTimeAsync(900);
    expect(requests).toHaveLength(0);

    page.loading = false;
    await vi.advanceTimersByTimeAsync(300);
    expect(requests).toHaveLength(1);
    requests[0].resolve("list");
    await vi.advanceTimersByTimeAsync(0);
    expect(applied).toEqual([{ body: "list", state: { page: 1 }, events: { created: 1, listChanges: 1 } }]);
  });

  it("keeps the events when the filters change during the request", async () => {
    const { page, requests, applied, refresher } = setup();
    refresher.add({ created: true, forList: true });
    await vi.advanceTimersByTimeAsync(300);
    page.state = { page: 2 };
    requests[0].resolve("old filters");
    await vi.advanceTimersByTimeAsync(300);
    expect(applied).toEqual([]);
    expect(requests).toHaveLength(2);
    expect(requests[1].state).toEqual({ page: 2 });
    requests[1].resolve("page 2");
    await vi.advanceTimersByTimeAsync(0);
    expect(applied).toEqual([{ body: "page 2", state: { page: 2 }, events: { created: 1, listChanges: 1 } }]);
  });

  it("gives the events of an aborted request to the newer request", async () => {
    const { requests, applied, refresher } = setup();
    refresher.add({ created: true, forList: true });
    await vi.advanceTimersByTimeAsync(300);
    refresher.add({ created: false, forList: true });
    await vi.advanceTimersByTimeAsync(300);
    expect(requests).toHaveLength(2);
    expect(requests[0].signal.aborted).toBe(true);
    requests[1].resolve("list");
    await vi.advanceTimersByTimeAsync(0);
    expect(applied).toEqual([{ body: "list", state: { page: 1 }, events: { created: 1, listChanges: 2 } }]);
  });

  it("stops after dispose", async () => {
    const { requests, refresher } = setup();
    refresher.add({ created: true, forList: true });
    refresher.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(requests).toHaveLength(0);
  });
});
