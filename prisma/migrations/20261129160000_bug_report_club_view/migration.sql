-- A message from the admin that the club sees. The admin note stays internal.
ALTER TABLE "bug_reports" ADD COLUMN "club_message" TEXT;

-- When the club marked a "club_issue" report as done.
ALTER TABLE "bug_reports" ADD COLUMN "club_resolved_at" TIMESTAMPTZ(6);

-- The club page reads reports by club and status.
CREATE INDEX "bug_reports_club_id_status_created_at_idx" ON "bug_reports"("club_id", "status", "created_at" DESC);
