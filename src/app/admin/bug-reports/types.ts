export type BugReportStatus = "new" | "in_progress" | "resolved" | "wont_fix" | "club_issue";
export type BugReportPriority = "high" | "medium" | "low";
export type BugReportKind = "problem" | "suggestion";
export type BugReportTopic = "schedule" | "attendance" | "payments" | "notifications" | "profile" | "players" | "other";
export type BugReportReporter = "player" | "coach" | "admin";

/** One report as the admin API sends it (dates are ISO strings). */
export type BugReportRow = {
  id: string;
  reporterType: BugReportReporter;
  playerId: string | null;
  playerName: string | null;
  clubId: string | null;
  clubName: string | null;
  coachGroupId: string | null;
  coachGroupName: string | null;
  kind: BugReportKind;
  topic: BugReportTopic | null;
  description: string;
  pageUrl: string | null;
  userAgent: string | null;
  viewport: string | null;
  status: BugReportStatus;
  priority: BugReportPriority | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  images: Array<{ id: string; imageUrl: string; position: number }>;
};

export type BugReportListResponse = {
  items: BugReportRow[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Record<BugReportStatus, number>;
  /** Missing when an older server answers. The filters then show no counts. */
  facets?: Record<"kind" | "topic" | "reporter" | "priority" | "club", BugReportFacet>;
};

/** Report counts for one filter. `all` counts every value of that filter. */
export type BugReportFacet = { all: number; values: Record<string, number> };
