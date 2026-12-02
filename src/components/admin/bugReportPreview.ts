import type { BugReportRow } from "@/app/admin/bug-reports/types";

export function bugReportPreview(description: string) {
  const text = description.replace(/\s+/g, " ").trim();
  const characters = Array.from(text);
  return characters.length > 160 ? `${characters.slice(0, 160).join("")}…` : text;
}

export function bugReportSender(report: Pick<BugReportRow, "reporterType" | "playerName" | "coachGroupName">) {
  if (report.reporterType === "player") return report.playerName ? `Родител / състезател: ${report.playerName}` : "Родител / състезател";
  if (report.reporterType === "coach") return report.coachGroupName ? `Треньор: ${report.coachGroupName}` : "Треньор";
  return "Админ";
}
