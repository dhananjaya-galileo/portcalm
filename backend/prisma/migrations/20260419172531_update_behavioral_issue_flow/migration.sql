/*
  Warnings:

  - The values [SUSPENSION,CESSATION] on the enum `BehavioralOutcomeType` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "BehavioralLetterStatus" AS ENUM ('PENDING_GM_APPROVAL', 'GM_APPROVED', 'GM_REJECTED', 'ISSUED');

-- AlterEnum
ALTER TYPE "BehavioralIssueStatus" ADD VALUE 'PENDING_LETTER_APPROVAL';

-- AlterEnum
BEGIN;
CREATE TYPE "BehavioralOutcomeType_new" AS ENUM ('FIRST_WARNING', 'PIP', 'TERMINATION');
ALTER TABLE "BehavioralIssue" ALTER COLUMN "outcomeType" TYPE "BehavioralOutcomeType_new" USING ("outcomeType"::text::"BehavioralOutcomeType_new");
ALTER TYPE "BehavioralOutcomeType" RENAME TO "BehavioralOutcomeType_old";
ALTER TYPE "BehavioralOutcomeType_new" RENAME TO "BehavioralOutcomeType";
DROP TYPE "public"."BehavioralOutcomeType_old";
COMMIT;

-- AlterTable
ALTER TABLE "BehavioralIssue" ADD COLUMN     "gmApprovedAt" TIMESTAMP(3),
ADD COLUMN     "gmComment" TEXT,
ADD COLUMN     "gmId" TEXT,
ADD COLUMN     "gmRejectedAt" TIMESTAMP(3),
ADD COLUMN     "letterSentToGmAt" TIMESTAMP(3),
ADD COLUMN     "letterStatus" "BehavioralLetterStatus";

-- CreateIndex
CREATE INDEX "BehavioralIssue_letterStatus_idx" ON "BehavioralIssue"("letterStatus");
