-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BehavioralOutcomeType" ADD VALUE 'SUSPENSION';
ALTER TYPE "BehavioralOutcomeType" ADD VALUE 'DETAILED_TERMINATION';
ALTER TYPE "BehavioralOutcomeType" ADD VALUE 'CESSATION_OF_EMPLOYMENT';

-- AlterTable
ALTER TABLE "BehavioralIssue" ADD COLUMN     "isSupervisorApproved" BOOLEAN NOT NULL DEFAULT false;
