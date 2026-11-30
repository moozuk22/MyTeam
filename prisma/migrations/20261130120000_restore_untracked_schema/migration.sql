-- Restore schema objects that were made outside the migrations.
-- Each object is created only when it does not exist. On a database that already
-- has them (for example production), this file changes nothing.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'UserRole' AND n.nspname = 'public') THEN
    CREATE TYPE "UserRole" AS ENUM ('admin', 'coach');
  END IF;

  IF to_regclass('public.users') IS NULL THEN
    CREATE TABLE "users" (
      "id" UUID NOT NULL DEFAULT gen_random_uuid(),
      "password" TEXT NOT NULL,
      "roles" "UserRole"[],
      "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "users_pkey" PRIMARY KEY ("id")
    );
  END IF;

  IF to_regclass('public.images') IS NULL THEN
    CREATE TABLE "images" (
      "id" UUID NOT NULL DEFAULT gen_random_uuid(),
      "player_id" UUID NOT NULL,
      "image_url" TEXT NOT NULL,
      "is_admin_view" BOOLEAN NOT NULL,
      CONSTRAINT "images_pkey" PRIMARY KEY ("id")
    );
    CREATE INDEX "images_player_id_idx" ON "images"("player_id");
    ALTER TABLE "images" ADD CONSTRAINT "images_player_id_fkey"
      FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  -- 20260314120000 made "players"."nfc_tag_id" NOT NULL. The app does not write it any more,
  -- so a new player cannot be saved while the column is NOT NULL. Keep the column and its data.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'players' AND column_name = 'nfc_tag_id' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE "players" ALTER COLUMN "nfc_tag_id" DROP NOT NULL;
  END IF;
END $$;

ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "image_url" TEXT;
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "image_public_id" TEXT;
