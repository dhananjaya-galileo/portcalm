-- DropIndex
DROP INDEX "EmployeeConfirmation_employeeId_idx";

-- DropIndex
DROP INDEX "EmployeeConfirmation_isDivisionApproved_idx";

-- DropIndex
DROP INDEX "EmployeeConfirmation_recommendedStatus_idx";

-- DropIndex
DROP INDEX "EmployeeConfirmation_supervisorId_idx";

-- AlterTable
ALTER TABLE "EmployeeConfirmation" ADD COLUMN     "employeeAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "employeeComment" TEXT,
ADD COLUMN     "isEmployeeAcknowledged" BOOLEAN NOT NULL DEFAULT false;
