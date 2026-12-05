/**
 * Keeps late responses from replacing newer data. Each request gets a number; only the latest
 * request for the same scope (for example the club and coach-group view) may update the page.
 * A background request (a live update) aborts the previous background request. It never aborts
 * a request that a user action waits for, because that caller uses the returned data.
 */
export function createRequestGate() {
  let latest = 0;
  let background: AbortController | null = null;
  return {
    start(scope: string, options: { background?: boolean } = {}) {
      const id = ++latest;
      let signal: AbortSignal | undefined;
      if (options.background) {
        background?.abort();
        background = new AbortController();
        signal = background.signal;
      }
      return { signal, isCurrent: (currentScope: string) => id === latest && currentScope === scope };
    },
  };
}
