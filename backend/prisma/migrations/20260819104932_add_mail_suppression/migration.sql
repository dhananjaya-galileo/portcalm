-- CreateEnum
CREATE TYPE "MailSuppressionReason" AS ENUM ('HARD_BOUNCE', 'SOFT_BOUNCE', 'COMPLAINT', 'BLOCKED', 'INVALID', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "MailSuppressionSource" AS ENUM ('BREVO', 'MANUAL', 'BACKFILL');

-- CreateTable
CREATE TABLE "MailSuppression" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "reason" "MailSuppressionReason" NOT NULL,
    "source" "MailSuppressionSource" NOT NULL,
    "rawEventType" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hitCount" INTEGER NOT NULL DEFAULT 1,
    "rawPayload" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailSuppression_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MailSuppression_email_key" ON "MailSuppression"("email");

-- CreateIndex
CREATE INDEX "MailSuppression_reason_idx" ON "MailSuppression"("reason");

-- CreateIndex
CREATE INDEX "MailSuppression_active_idx" ON "MailSuppression"("active");

-- CreateIndex
CREATE INDEX "MailSuppression_source_idx" ON "MailSuppression"("source");
