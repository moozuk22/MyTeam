/**
 * Live events for the admin page of bug reports. The events stay in the memory of one server
 * process. Production runs one process, so every open admin page gets them.
 */
export type BugReportEvent = {
  type: "bug-report-changed";
  change: "created" | "updated";
  reportId: string;
  timestamp: number;
};

type BugReportSubscriber = (event: BugReportEvent) => void;

const subscribers = new Set<BugReportSubscriber>();

export function subscribeBugReportEvents(subscriber: BugReportSubscriber) {
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

/** Never throws. A live event must not make a saved report fail. */
export function publishBugReportChanged(change: BugReportEvent["change"], reportId: string) {
  if (subscribers.size === 0) return;

  const event: BugReportEvent = { type: "bug-report-changed", change, reportId, timestamp: Date.now() };

  for (const subscriber of subscribers) {
    try {
      subscriber(event);
    } catch (error) {
      console.error("Bug report event subscriber error:", error instanceof Error ? error.message : "unknown error");
    }
  }
}
