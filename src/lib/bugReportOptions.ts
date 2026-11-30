/** Options and limits that the report form and the server both use. Keep this file free of server imports. */
type BugReportKind = "problem" | "suggestion";
type BugReportTopic = "schedule" | "attendance" | "payments" | "notifications" | "profile" | "players" | "other";
type BugReportStatus = "new" | "in_progress" | "resolved" | "wont_fix" | "club_issue";
type BugReportPriority = "high" | "medium" | "low";
type BugReportReporter = "player" | "coach" | "admin";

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

/** Every topic, for admin filters. */
export const BUG_REPORT_ALL_TOPICS: BugReportTopic[] = ["schedule", "attendance", "payments", "notifications", "profile", "players", "other"];

/** Topics in the order that each audience sees them. */
export const BUG_REPORT_TOPICS: Record<BugReportAudience, BugReportTopic[]> = {
  player: ["schedule", "payments", "notifications", "profile", "other"],
  staff: ["players", "attendance", "payments", "notifications", "other"],
};

export const BUG_REPORT_STATUSES: BugReportStatus[] = ["new", "in_progress", "club_issue", "resolved", "wont_fix"];

export const BUG_REPORT_STATUS_LABELS: Record<BugReportStatus, string> = {
  new: "Нов",
  in_progress: "В работа",
  resolved: "Решен",
  wont_fix: "Отхвърлен",
  club_issue: "За клуба",
};

/** Highest first. */
export const BUG_REPORT_PRIORITIES: BugReportPriority[] = ["high", "medium", "low"];

export const BUG_REPORT_PRIORITY_LABELS: Record<BugReportPriority, string> = {
  high: "Висок",
  medium: "Среден",
  low: "Нисък",
};

export const BUG_REPORT_REPORTER_LABELS: Record<BugReportReporter, string> = {
  player: "Състезател",
  coach: "Треньор",
  admin: "Админ",
};

export const BUG_REPORT_ADMIN_NOTE_MAX = 2000;
export const BUG_REPORT_CLUB_MESSAGE_MAX = 1000;
export const BUG_REPORT_PAGE_SIZE = 20;
