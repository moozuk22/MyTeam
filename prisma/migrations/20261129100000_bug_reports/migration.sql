-- Problems and suggestions from players and coaches. Only platform admins read them.
CREATE TYPE "bug_report_reporter" AS ENUM ('player', 'coach', 'admin');
CREATE TYPE "bug_report_kind" AS ENUM ('problem', 'suggestion');
CREATE TYPE "bug_report_topic" AS ENUM ('schedule', 'attendance', 'payments', 'notifications', 'profile', 'players', 'other');
CREATE TYPE "bug_report_status" AS ENUM ('new', 'in_progress', 'resolved', 'wont_fix');
CREATE TABLE "bug_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reporter_type" "bug_report_reporter" NOT NULL,
    "reporter_user_id" TEXT,
    "player_id" UUID,
    "player_name" TEXT,
    "club_id" UUID,
    "club_name" TEXT,
    "kind" "bug_report_kind" NOT NULL DEFAULT 'problem',
    "topic" "bug_report_topic",
    "description" TEXT NOT NULL,
    "page_url" TEXT,
    "user_agent" TEXT,
    "viewport" TEXT,
    "status" "bug_report_status" NOT NULL DEFAULT 'new',
    "admin_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bug_reports_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "bug_report_images" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "bug_report_id" UUID NOT NULL,
    "image_url" TEXT NOT NULL,
    "image_public_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bug_report_images_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "bug_reports_status_created_at_idx" ON "bug_reports"("status", "created_at" DESC);
CREATE INDEX "bug_reports_created_at_idx" ON "bug_reports"("created_at" DESC);
CREATE INDEX "bug_reports_player_id_created_at_idx" ON "bug_reports"("player_id", "created_at");
CREATE INDEX "bug_reports_reporter_user_id_created_at_idx" ON "bug_reports"("reporter_user_id", "created_at");
CREATE INDEX "bug_report_images_bug_report_id_position_idx" ON "bug_report_images"("bug_report_id", "position");
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bug_report_images" ADD CONSTRAINT "bug_report_images_bug_report_id_fkey" FOREIGN KEY ("bug_report_id") REFERENCES "bug_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
