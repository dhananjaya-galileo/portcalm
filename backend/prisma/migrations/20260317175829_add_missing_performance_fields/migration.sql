-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReviewStatus" ADD VALUE 'PENDING_EMPLOYEE_ACKNOWLEDGEMENT';
ALTER TYPE "ReviewStatus" ADD VALUE 'CORRECTION_REQUIRED';

-- AlterTable
ALTER TABLE "PerformanceReview" ADD COLUMN     "divisionComment" TEXT,
ADD COLUMN     "divisionRequestedCorrectionsAt" TIMESTAMP(3),
ADD COLUMN     "employeeAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "employeeComment" TEXT,
ADD COLUMN     "isDivisionRequestedCorrections" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isEmployeeAcknowledged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isOneOnOneDiscussion" BOOLEAN NOT NULL DEFAULT false;
