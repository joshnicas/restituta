CREATE TABLE "push_devices" (
  "id" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "expoPushToken" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "deviceName" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_devices_expoPushToken_key" ON "push_devices"("expoPushToken");
CREATE INDEX "push_devices_userId_isActive_idx" ON "push_devices"("userId", "isActive");
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "notifications" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'ANNOUNCEMENT',
  "targetType" TEXT NOT NULL DEFAULT 'ALL',
  "targetCriteria" JSONB NOT NULL DEFAULT '{}',
  "data" JSONB NOT NULL DEFAULT '{}',
  "createdBy" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "scheduledAt" TIMESTAMP(3),
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "notifications_status_scheduledAt_idx" ON "notifications"("status", "scheduledAt");
CREATE INDEX "notifications_createdAt_idx" ON "notifications"("createdAt");

CREATE TABLE "notification_recipients" (
  "id" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "readAt" TIMESTAMP(3),
  "deliveryStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "deliveredAt" TIMESTAMP(3),
  "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_recipients_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "notification_recipients_notificationId_userId_key" ON "notification_recipients"("notificationId", "userId");
CREATE INDEX "notification_recipients_userId_readAt_createdAt_idx" ON "notification_recipients"("userId", "readAt", "createdAt");
CREATE INDEX "notification_recipients_notificationId_deliveryStatus_idx" ON "notification_recipients"("notificationId", "deliveryStatus");
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
