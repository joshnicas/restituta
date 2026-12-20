CREATE TABLE "automatic_notification_rules" (
  "category" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "triggerMinutes" JSONB NOT NULL DEFAULT '[]',
  "maxReminders" INTEGER NOT NULL DEFAULT 2,
  "repeatEveryMinutes" INTEGER,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "automatic_notification_rules_pkey" PRIMARY KEY ("category")
);

CREATE TABLE "automatic_notification_logs" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "triggerKey" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "failureReason" TEXT,
  "notificationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "automatic_notification_logs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "automatic_notification_logs_category_userId_triggerKey_key" ON "automatic_notification_logs"("category", "userId", "triggerKey");
CREATE INDEX "automatic_notification_logs_status_scheduledAt_idx" ON "automatic_notification_logs"("status", "scheduledAt");
CREATE INDEX "automatic_notification_logs_category_userId_idx" ON "automatic_notification_logs"("category", "userId");
ALTER TABLE "automatic_notification_logs" ADD CONSTRAINT "automatic_notification_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "automatic_notification_logs" ADD CONSTRAINT "automatic_notification_logs_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "notifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notification_recipients" ADD COLUMN "expoTicketIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "notification_recipients" ADD COLUMN "expoTicketTokens" JSONB NOT NULL DEFAULT '[]';
