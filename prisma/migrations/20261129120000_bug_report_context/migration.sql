-- Save the coach group and, for staff reports, the open member page player.
ALTER TABLE "bug_reports" ADD COLUMN     "coach_group_id" UUID,
ADD COLUMN     "coach_group_name" TEXT;
CREATE INDEX "bug_reports_coach_group_id_idx" ON "bug_reports"("coach_group_id");
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_coach_group_id_fkey" FOREIGN KEY ("coach_group_id") REFERENCES "coach_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
