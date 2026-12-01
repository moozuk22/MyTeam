/**
 * Live events for problem reports. The events stay in the memory of one server process.
 * Production runs one process, so every open page gets them.
 *
 * - The admin page `/admin/bug-reports` gets every event.
 * - The club page gets only the changes of the reports in its scope: one club and one coach group,
 *   or the club-level reports (no group). Player reports can reach both.
 */
export type BugReportEvent = {
  type: "bug-report-changed";
  change: "created" | "updated";
  reportId: string;
  timestamp: number;
};

export type ClubBugReportEvent = {
  type: "club-bug-report-changed";
  reportId: string;
  timestamp: number;
};

/** The club and the coach group of a report. `coachGroupId: null` is the club-level scope. */
export type BugReportEventScope = { clubId: string | null; coachGroupId: string | null; additionalCoachGroupIds?: string[] };

type BugReportSubscriber = (event: BugReportEvent) => void;
type ClubBugReportSubscriber = (event: ClubBugReportEvent) => void;

const subscribers = new Set<BugReportSubscriber>();
const clubSubscribers = new Map<string, Set<ClubBugReportSubscriber>>();

function scopeKey(clubId: string, coachGroupId: string | null) {
  return `${clubId}:${coachGroupId ?? ""}`;
}

export function subscribeBugReportEvents(subscriber: BugReportSubscriber) {
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

export function subscribeClubBugReportEvents(clubId: string, coachGroupId: string | null, subscriber: ClubBugReportSubscriber) {
  const key = scopeKey(clubId, coachGroupId);
  let set = clubSubscribers.get(key);
  if (!set) {
    set = new Set();
    clubSubscribers.set(key, set);
  }
  set.add(subscriber);
  return () => {
    const current = clubSubscribers.get(key);
    if (!current) return;
    current.delete(subscriber);
    if (current.size === 0) clubSubscribers.delete(key);
  };
}

function notify<E>(list: Iterable<(event: E) => void>, event: E) {
  for (const subscriber of list) {
    try {
      subscriber(event);
    } catch (error) {
      console.error("Bug report event subscriber error:", error instanceof Error ? error.message : "unknown error");
    }
  }
}

/**
 * Never throws. A live event must not make a saved report fail.
 * With a `scope`, an update also goes to the club page of that scope. A new report does not:
 * the club sees only reports that the team sent to the club.
 */
export function publishBugReportChanged(change: BugReportEvent["change"], reportId: string, scope?: BugReportEventScope | null) {
  const timestamp = Date.now();
  if (subscribers.size > 0) {
    notify([...subscribers], { type: "bug-report-changed", change, reportId, timestamp } satisfies BugReportEvent);
  }
  if (change !== "updated" || !scope?.clubId) return;
  const groupIds = new Set([scope.coachGroupId, ...(scope.additionalCoachGroupIds ?? [])]);
  for (const groupId of groupIds) {
    const club = clubSubscribers.get(scopeKey(scope.clubId, groupId));
    if (club?.size) {
      notify([...club], { type: "club-bug-report-changed", reportId, timestamp } satisfies ClubBugReportEvent);
    }
  }
}
