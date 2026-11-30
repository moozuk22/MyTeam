-- Reports that the club must fix, not the dev team.
ALTER TYPE "bug_report_status" ADD VALUE 'club_issue';

-- Optional priority. Empty means that an admin did not set it yet.
CREATE TYPE "bug_report_priority" AS ENUM ('high', 'medium', 'low');
ALTER TABLE "bug_reports" ADD COLUMN "priority" "bug_report_priority";
CREATE INDEX "bug_reports_priority_created_at_idx" ON "bug_reports"("priority", "created_at" DESC);
