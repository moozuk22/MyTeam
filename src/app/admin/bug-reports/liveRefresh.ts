/** Live events that the list does not show yet. */
export type LiveEvents = { created: number; listChanges: number };

/**
 * Loads the list again after live events, at most once in `delayMs`.
 *
 * - While the page loads new filters or a new page, the events stay and the refresh runs after
 *   that load. That load can have started before the change was saved.
 * - A newer refresh aborts the older one and takes over its events.
 * - When the filters changed during the request, the answer is not used and the events stay.
 */
export function createLiveListRefresher<S, T>(options: {
  /** The filters that the page shows now, and a key that changes when they change. */
  snapshot: () => { key: string; state: S };
  isLoading: () => boolean;
  load: (state: S, signal: AbortSignal) => Promise<T | null>;
  apply: (body: T, state: S, events: LiveEvents) => void;
  delayMs?: number;
}) {
  const delayMs = options.delayMs ?? 300;
  let pending: LiveEvents = { created: 0, listChanges: 0 };
  let inFlight: LiveEvents = { created: 0, listChanges: 0 };
  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const schedule = () => {
    if (disposed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(refresh, delayMs);
  };

  const keep = (events: LiveEvents) => {
    pending = { created: pending.created + events.created, listChanges: pending.listChanges + events.listChanges };
  };

  function refresh() {
    timer = undefined;
    if (disposed) return;
    if (options.isLoading()) {
      schedule();
      return;
    }
    const { key, state } = options.snapshot();
    const events = { created: pending.created + inFlight.created, listChanges: pending.listChanges + inFlight.listChanges };
    pending = { created: 0, listChanges: 0 };
    inFlight = events;
    controller?.abort();
    const current = new AbortController();
    controller = current;
    const finish = () => {
      if (controller !== current) return false;
      controller = null;
      inFlight = { created: 0, listChanges: 0 };
      return true;
    };
    options
      .load(state, current.signal)
      .then((body) => {
        if (!finish() || disposed || !body) return;
        if (options.isLoading() || options.snapshot().key !== key) {
          keep(events);
          schedule();
          return;
        }
        options.apply(body, state, events);
      })
      .catch(() => {
        // An abort by a newer refresh is not an error. Otherwise the next event or a manual reload loads the list again.
        finish();
      });
  }

  return {
    /** One live event. `forList`: the list does not show the change yet. */
    add(event: { created: boolean; forList: boolean }) {
      keep({ created: event.created ? 1 : 0, listChanges: event.forList ? 1 : 0 });
      schedule();
    },
    dispose() {
      disposed = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
    },
  };
}
