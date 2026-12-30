-- AlterTable
ALTER TABLE "ConfirmationChangeLog" ADD COLUMN     "contractClause" TEXT,
ADD COLUMN     "lastWorkingDate" TIMESTAMP(3),
ADD COLUMN     "requestorAddress" TEXT,
ADD COLUMN     "requestorName" TEXT,
ADD COLUMN     "terminationDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "EmployeeConfirmation" ADD COLUMN     "divisionRequestedCorrectionsAt" TIMESTAMP(3),
ADD COLUMN     "isDivisionRequestedCorrections" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isOneOnOneDiscussion" BOOLEAN NOT NULL DEFAULT false;
