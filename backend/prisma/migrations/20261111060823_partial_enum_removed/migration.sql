/*
  Warnings:

  - The values [PARTIAL] on the enum `RevenueReportEmailRunStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "RevenueReportEmailRunStatus_new" AS ENUM ('QUEUED', 'SUCCESS', 'FAILED');
ALTER TABLE "RevenueReportEmailRun" ALTER COLUMN "status" TYPE "RevenueReportEmailRunStatus_new" USING ("status"::text::"RevenueReportEmailRunStatus_new");
ALTER TYPE "RevenueReportEmailRunStatus" RENAME TO "RevenueReportEmailRunStatus_old";
ALTER TYPE "RevenueReportEmailRunStatus_new" RENAME TO "RevenueReportEmailRunStatus";
DROP TYPE "public"."RevenueReportEmailRunStatus_old";
COMMIT;

-- AlterTable
ALTER TABLE "RevenueReportEmailRun" ADD COLUMN     "jobId" VARCHAR(64),
ADD COLUMN     "sentAt" TIMESTAMPTZ(6);
