-- AlterEnum
ALTER TYPE "ReportScheduleRunStatus" ADD VALUE IF NOT EXISTS 'QUEUED';
ALTER TYPE "ReportScheduleRunStatus" ADD VALUE IF NOT EXISTS 'PARTIAL';

-- AlterTable
ALTER TABLE "ReportScheduleRun" ADD COLUMN IF NOT EXISTS "deliveryDetails" JSONB;
