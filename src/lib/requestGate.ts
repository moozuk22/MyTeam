/**
 * Keeps late responses from replacing newer data. Each request gets a number. A response updates
 * the page only if no newer response was applied and the scope (for example the club and
 * coach-group view) did not change. A newer request that fails or is aborted does not block an
 * earlier response.
 * A background request (a live update) aborts the previous background request. It never aborts
 * a request that a user action waits for, because that caller uses the returned data.
 */
export function createRequestGate() {
  let latest = 0;
  let applied = 0;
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
      return {
        signal,
        /** Returns true, and records this response as applied, if the caller can update the page. */
        apply(currentScope: string) {
          if (currentScope !== scope || id <= applied) return false;
          applied = id;
          return true;
        },
      };
    },
  };
}
