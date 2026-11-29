/** Options and limits that the report form and the server both use. Keep this file free of server imports. */
type BugReportKind = "problem" | "suggestion";
type BugReportTopic = "schedule" | "attendance" | "payments" | "notifications" | "profile" | "players" | "other";

export const BUG_REPORT_DESCRIPTION_MIN = 10;
export const BUG_REPORT_DESCRIPTION_MAX = 2000;
export const BUG_REPORT_MAX_IMAGES = 3;
export const BUG_REPORT_MAX_IMAGE_BYTES = 9 * 1024 * 1024;
export const BUG_REPORT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Reports that one player card or one staff account can send in one hour. */
export const BUG_REPORT_HOURLY_LIMIT = 5;

export type BugReportAudience = "player" | "staff";

export const BUG_REPORT_KIND_LABELS: Record<BugReportKind, string> = {
  problem: "Проблем",
  suggestion: "Предложение",
};

export const BUG_REPORT_TOPIC_LABELS: Record<BugReportTopic, string> = {
  schedule: "Тренировки и график",
  attendance: "Тренировки и присъствие",
  payments: "Плащания",
  notifications: "Известия",
  profile: "Профил и карта",
  players: "Състезатели",
  other: "Друго",
};

/** Topics in the order that each audience sees them. */
export const BUG_REPORT_TOPICS: Record<BugReportAudience, BugReportTopic[]> = {
  player: ["schedule", "payments", "notifications", "profile", "other"],
  staff: ["players", "attendance", "payments", "notifications", "other"],
};
