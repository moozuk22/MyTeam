const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Shows a time as dd.mm.yyyy HH:mm in the Sofia time zone. */
export function formatBugReportDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const part = Object.fromEntries(DATE_TIME.formatToParts(date).map((p) => [p.type, p.value]));
  return `${part.day}.${part.month}.${part.year} ${part.hour}:${part.minute}`;
}

/** A link to the admin club page for the club and group of a report. */
export function bugReportClubHref(clubId: string | null, coachGroupId: string | null) {
  if (!clubId) return null;
  const params = new URLSearchParams({ clubId });
  if (coachGroupId) params.set("coachGroupId", coachGroupId);
  return `/admin/members?${params.toString()}`;
}

/** Saved member paths hide the card code, so they cannot open as links. */
export function isOpenableBugReportPath(pageUrl: string | null): pageUrl is string {
  return !!pageUrl && pageUrl.startsWith("/") && !pageUrl.startsWith("//") && !pageUrl.includes("[cardCode]");
}

/** The last page that has reports. An empty list still has page 1. */
export function lastBugReportPage(total: number, pageSize: number) {
  return Math.max(1, Math.ceil(total / pageSize));
}
