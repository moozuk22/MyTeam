-- Restore tables that were made outside the migrations after 20260314120000.
-- Later migrations need them, so a new, empty database cannot be built without them.
-- Each table is created only when it does not exist, in the shape that the later migrations expect.
-- On a database that already has the table (for example production), this file changes nothing.

DO $$
BEGIN
  IF to_regclass('public.cards') IS NULL THEN
    CREATE TABLE "cards" (
      "id" TEXT NOT NULL,
      "cardCode" TEXT NOT NULL,
      "playerId" UUID NOT NULL,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
    );
    CREATE UNIQUE INDEX "cards_cardCode_key" ON "cards"("cardCode");
    -- 20260503030000_add_cards_player_id_index adds "cards_playerId_idx".
    ALTER TABLE "cards" ADD CONSTRAINT "cards_playerId_fkey"
      FOREIGN KEY ("playerId") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.push_subscriptions') IS NULL THEN
    CREATE TABLE "push_subscriptions" (
      "id" TEXT NOT NULL,
      "playerId" UUID NOT NULL,
      "endpoint" TEXT NOT NULL,
      "p256dh" TEXT NOT NULL,
      "auth" TEXT NOT NULL,
      "userAgent" TEXT,
      "device" TEXT,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
    );
    -- 20260901160000_allow_shared_member_push_endpoints replaces this index.
    CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");
    CREATE INDEX "push_subscriptions_playerId_isActive_idx" ON "push_subscriptions"("playerId", "isActive");
    ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_playerId_fkey"
      FOREIGN KEY ("playerId") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF to_regclass('public.player_notifications') IS NULL THEN
    -- 20261107010000_player_notification_images adds "image_url" and "image_public_id".
    CREATE TABLE "player_notifications" (
      "id" TEXT NOT NULL,
      "playerId" UUID NOT NULL,
      "type" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "body" TEXT NOT NULL,
      "url" TEXT,
      "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "readAt" TIMESTAMP(3),
      CONSTRAINT "player_notifications_pkey" PRIMARY KEY ("id")
    );
    CREATE INDEX "player_notifications_playerId_sentAt_idx" ON "player_notifications"("playerId", "sentAt");
    CREATE INDEX "player_notifications_playerId_readAt_idx" ON "player_notifications"("playerId", "readAt");
    ALTER TABLE "player_notifications" ADD CONSTRAINT "player_notifications_playerId_fkey"
      FOREIGN KEY ("playerId") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
