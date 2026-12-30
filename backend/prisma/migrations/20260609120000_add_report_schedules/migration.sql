-- CreateEnum
CREATE TYPE "ReportFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ReportScheduleRunStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');

-- CreateTable
CREATE TABLE "ReportSchedule" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "reportKeys" TEXT[],
    "filters" JSONB NOT NULL DEFAULT '{}',
    "recipients" TEXT[],
    "frequency" "ReportFrequency" NOT NULL,
    "cronExpression" VARCHAR(100),
    "scheduledTime" VARCHAR(5) NOT NULL DEFAULT '09:00',
    "scheduledDay" INTEGER,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Colombo',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMPTZ(6),
    "nextRunAt" TIMESTAMPTZ(6),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ReportSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportScheduleRun" (
    "id" UUID NOT NULL,
    "scheduleId" UUID NOT NULL,
    "status" "ReportScheduleRunStatus" NOT NULL DEFAULT 'PENDING',
    "rowCount" INTEGER,
    "error" TEXT,
    "ranAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportScheduleRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReportSchedule_isActive_nextRunAt_idx" ON "ReportSchedule"("isActive", "nextRunAt");

-- CreateIndex
CREATE INDEX "ReportSchedule_createdBy_idx" ON "ReportSchedule"("createdBy");

-- CreateIndex
CREATE INDEX "ReportScheduleRun_scheduleId_idx" ON "ReportScheduleRun"("scheduleId");

-- CreateIndex
CREATE INDEX "ReportScheduleRun_ranAt_idx" ON "ReportScheduleRun"("ranAt");

-- AddForeignKey
ALTER TABLE "ReportScheduleRun" ADD CONSTRAINT "ReportScheduleRun_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ReportSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
