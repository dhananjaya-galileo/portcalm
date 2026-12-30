-- CreateEnum
CREATE TYPE "RevenueReportEmailTrigger" AS ENUM ('SCHEDULED', 'MANUAL');

-- CreateEnum
CREATE TYPE "RevenueReportEmailRunStatus" AS ENUM ('SUCCESS', 'PARTIAL', 'FAILED');

-- CreateTable
CREATE TABLE "RevenueReportEmailSetting" (
    "id" VARCHAR(32) NOT NULL DEFAULT 'default',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "cutoffDay" INTEGER NOT NULL DEFAULT 2,
    "sendTime" VARCHAR(5) NOT NULL DEFAULT '09:00',
    "stakeholderUserIds" UUID[],
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RevenueReportEmailSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueReportEmailRun" (
    "id" UUID NOT NULL,
    "reportMonth" VARCHAR(7) NOT NULL,
    "trigger" "RevenueReportEmailTrigger" NOT NULL,
    "status" "RevenueReportEmailRunStatus" NOT NULL,
    "recipients" JSONB NOT NULL DEFAULT '[]',
    "error" TEXT,
    "triggeredBy" UUID,
    "ranAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevenueReportEmailRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RevenueReportEmailRun_reportMonth_trigger_idx" ON "RevenueReportEmailRun"("reportMonth", "trigger");

-- CreateIndex
CREATE INDEX "RevenueReportEmailRun_ranAt_idx" ON "RevenueReportEmailRun"("ranAt");
