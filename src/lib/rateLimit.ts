// In-memory fixed-window rate limiter.
//
// Production runs one PM2 process in fork mode, so a process-local Map is a
// correct shared counter for the whole server. This is the same constraint the
// in-memory SSE event buses rely on. If production ever moves to cluster mode
// or more processes, these counters split per process and the limiter must move
// to a shared store (for example Redis or a PostgreSQL table).

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

const store = new Map<string, RateLimitEntry>();

// Remove expired entries at most once a minute, so the Map does not grow without
// bound under enumeration from many IP addresses.
let lastSweepAt = 0;
const SWEEP_INTERVAL_MS = 60_000;

function sweepExpired(now: number): void {
  if (now - lastSweepAt < SWEEP_INTERVAL_MS) {
    return;
  }
  lastSweepAt = now;
  for (const [key, entry] of store) {
    if (entry.resetAt <= now) {
      store.delete(key);
    }
  }
}

/**
 * Count one event for `key` and report whether it is within `limit` events per
 * `windowMs`. A blocked call still returns the seconds until the window resets.
 * `now` is injectable for tests.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  sweepExpired(now);

  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }

  const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  if (entry.count >= limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  entry.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - entry.count), retryAfterSeconds };
}

/** Report the current state for `key` without counting an event. */
export function peekRateLimit(
  key: string,
  limit: number,
  now: number = Date.now(),
): RateLimitResult {
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, remaining: limit, retryAfterSeconds: 0 };
  }
  const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  if (entry.count >= limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  return { allowed: true, remaining: Math.max(0, limit - entry.count), retryAfterSeconds };
}

/** Clear the counter for `key`, for example after a successful login. */
export function resetRateLimit(key: string): void {
  store.delete(key);
}

/** Test helper: drop all counters. */
export function clearAllRateLimits(): void {
  store.clear();
  lastSweepAt = 0;
}
