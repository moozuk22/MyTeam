import type { BugReportKind, BugReportTopic } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BUG_REPORT_REPORTER_LABELS, BUG_REPORT_TOPIC_LABELS } from "@/lib/bugReportOptions";
import type { BugReportInput, BugReportReporterContext } from "@/lib/bugReports";
import { saveAdminNotificationHistory } from "@/lib/push/adminHistory";
import { sendPushToClubAdmins } from "@/lib/push/adminService";
import { sendPushToPlatformAdmins } from "@/lib/push/platformAdminService";
import { sendPushToMember } from "@/lib/push/service";
import type { PushNotificationPayload } from "@/lib/push/types";

type PushReporter = Pick<BugReportReporterContext, "reporterType" | "clubName" | "coachGroupName">;
type PushInput = Pick<BugReportInput, "kind" | "topic">;

/**
 * The push tells only who and where. It does not contain the description or the player name,
 * because push messages go through the push services of Google, Apple, and Mozilla.
 */
export function buildBugReportPushPayload(reporter: PushReporter, input: PushInput, reportId: string): PushNotificationPayload {
  const parts = [
    BUG_REPORT_REPORTER_LABELS[reporter.reporterType],
    reporter.clubName ?? "Без клуб",
    reporter.coachGroupName,
    input.topic ? BUG_REPORT_TOPIC_LABELS[input.topic] : null,
  ].filter((part): part is string => Boolean(part));
  return {
    title: input.kind === "suggestion" ? "Ново предложение" : "Нов сигнал",
    body: parts.join(" · "),
    url: "/admin/bug-reports",
    tag: `bug-report-${reportId}`,
    data: { type: "bug_report_created", reportId },
  };
}

/**
 * Tells the platform admins about a new report. Reports that an admin adds send no push.
 * Never throws: the report is already saved.
 */
export async function notifyPlatformAdminsOfBugReport(reporter: PushReporter, input: PushInput, reportId: string) {
  if (reporter.reporterType === "admin") return null;
  try {
    return await sendPushToPlatformAdmins(buildBugReportPushPayload(reporter, input, reportId));
  } catch (error) {
    console.error("Bug report push error:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

/** Who marked the report as resolved: the club of the report, or the MyTeam team (admins and developers). */
export type BugReportResolver = "club" | "myteam";

const DEFAULT_ICON = "/myteam-logo.webp";

function sofiaDate(date: Date) {
  // "en-GB" gives dd/mm/yyyy. The app shows dates as dd.mm.yyyy.
  return date.toLocaleDateString("en-GB", { timeZone: "Europe/Sofia" }).replaceAll("/", ".");
}

/**
 * The push to the person who sent the report. Like the admin push, it does not contain the description.
 * The date and the topic tell which report it is.
 */
export function buildBugReportResolvedPayload(input: {
  reportId: string;
  kind: BugReportKind;
  topic: BugReportTopic | null;
  createdAt: Date;
  clubName: string | null;
  resolver: BugReportResolver;
  url: string;
}): PushNotificationPayload {
  const suggestion = input.kind === "suggestion";
  const who =
    input.resolver === "club" ? (input.clubName ? `Клубът „${input.clubName}“` : "Вашият клуб") : "Екипът на MyTeam";
  const what = suggestion ? "изпълни предложението, което" : "реши сигнала, който";
  const topic = input.topic ? ` (${BUG_REPORT_TOPIC_LABELS[input.topic]})` : "";
  return {
    title: suggestion ? "Предложението ви е изпълнено" : "Сигналът ви е решен",
    body: `${who} ${what} изпратихте на ${sofiaDate(input.createdAt)}${topic}. Благодарим ви!`,
    url: input.url,
    icon: DEFAULT_ICON,
    badge: DEFAULT_ICON,
    tag: `bug-report-resolved-${input.reportId}`,
    data: { type: "bug_report_resolved", reportId: input.reportId, resolver: input.resolver },
  };
}

/**
 * Tells the person who sent the report that it is resolved. A player gets the push on the devices
 * of their card and in the notification list. A coach gets it on the devices of the coach group
 * (or of the club, when the report has no group) and in the club notification list.
 * Reports that an admin added send no push. Never throws: the status is already saved.
 */
export async function notifyReporterOfResolvedBugReport(reportId: string, resolver: BugReportResolver) {
  try {
    const report = await prisma.bugReport.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        status: true,
        reporterType: true,
        kind: true,
        topic: true,
        createdAt: true,
        clubId: true,
        coachGroupId: true,
        club: { select: { name: true } },
        player: {
          select: {
            id: true,
            cards: { where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 1, select: { cardCode: true } },
          },
        },
      },
    });
    // The report can change again before this runs. Tell only about a report that is still resolved.
    if (!report || report.status !== "resolved") return null;
    const base = { reportId: report.id, kind: report.kind, topic: report.topic, createdAt: report.createdAt, clubName: report.club?.name ?? null, resolver };

    if (report.reporterType === "player") {
      if (!report.player) return null;
      const cardCode = report.player.cards[0]?.cardCode;
      const payload = buildBugReportResolvedPayload({ ...base, url: cardCode ? `/member/${encodeURIComponent(cardCode)}` : "/" });
      return await sendPushToMember(report.player.id, payload, "bug_report_resolved");
    }

    if (report.reporterType === "coach") {
      if (!report.clubId) return null;
      const query = new URLSearchParams({ clubId: report.clubId });
      if (report.coachGroupId) query.set("coachGroupId", report.coachGroupId);
      const payload = buildBugReportResolvedPayload({ ...base, url: `/admin/members?${query}` });
      try {
        await saveAdminNotificationHistory({ clubId: report.clubId, type: "bug_report_resolved", payload, coachGroupId: report.coachGroupId });
      } catch (error) {
        console.error("Bug report resolved history error:", error instanceof Error ? error.message : "unknown error");
      }
      return await sendPushToClubAdmins(report.clubId, payload, report.coachGroupId);
    }

    return null;
  } catch (error) {
    console.error("Bug report resolved push error:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}
