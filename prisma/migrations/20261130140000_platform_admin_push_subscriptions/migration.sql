-- Devices of platform admins that get a push for each new problem report.
CREATE TABLE "platform_admin_push_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" TEXT,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" TEXT,
    "device" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "platform_admin_push_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "platform_admin_push_subscriptions_endpoint_key" ON "platform_admin_push_subscriptions"("endpoint");

CREATE INDEX "platform_admin_push_subscriptions_is_active_idx" ON "platform_admin_push_subscriptions"("is_active");
