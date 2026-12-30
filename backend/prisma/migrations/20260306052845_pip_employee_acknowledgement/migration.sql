-- DropIndex
DROP INDEX "EmployeePIP_employeeId_idx";

-- DropIndex
DROP INDEX "EmployeePIP_endDate_idx";

-- DropIndex
DROP INDEX "EmployeePIP_isDivisionApproved_idx";

-- DropIndex
DROP INDEX "EmployeePIP_status_idx";

-- DropIndex
DROP INDEX "EmployeePIP_supervisorId_idx";

-- AlterTable
ALTER TABLE "EmployeePIP" ADD COLUMN     "employeeAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "employeeComment" TEXT,
ADD COLUMN     "isEmployeeAcknowledged" BOOLEAN NOT NULL DEFAULT false;
