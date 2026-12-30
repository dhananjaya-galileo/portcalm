-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UnauthorizedAbsenceStatus" ADD VALUE 'REJECTED_PENDING_ER_CLOSURE';
ALTER TYPE "UnauthorizedAbsenceStatus" ADD VALUE 'CLOSED_REJECTED';

-- AlterTable
ALTER TABLE "UnauthorizedAbsenceCase" ADD COLUMN     "erClosedAt" TIMESTAMP(3),
ADD COLUMN     "erClosedBy" TEXT,
ADD COLUMN     "erClosureRemark" TEXT,
ADD COLUMN     "pendingActionReminderSentOn" TIMESTAMP(3),
ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedFromStatus" TEXT;
