-- CreateEnum
CREATE TYPE "ReviewType" AS ENUM ('PROBATION', 'CONTRACT_RENEWAL', 'ANNUAL_PERFORMANCE');

-- CreateEnum
CREATE TYPE "ContractRenewalStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ContractAction" AS ENUM ('RENEW', 'RENEW_WITH_CHANGES', 'EXTEND', 'TERMINATE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReviewStatus" ADD VALUE 'PENDING_EMPLOYEE_FINAL_SIGN_OFF';
ALTER TYPE "ReviewStatus" ADD VALUE 'PENDING_DIVISION_FINAL_APPROVAL';

-- AlterTable
ALTER TABLE "PerformanceReview" ADD COLUMN     "type" "ReviewType" NOT NULL DEFAULT 'PROBATION';

-- CreateTable
CREATE TABLE "EmployeeContractRenewal" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "status" "ContractRenewalStatus" NOT NULL DEFAULT 'PENDING',
    "recommendedAction" "ContractAction" NOT NULL,
    "justification" TEXT,
    "isExpatVisaRenewalRequired" BOOLEAN NOT NULL DEFAULT false,
    "visaRenewalStatus" TEXT,
    "isEmployeeAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "employeeAcknowledgedAt" TIMESTAMP(3),
    "isDivisionApproved" BOOLEAN NOT NULL DEFAULT false,
    "divisionApprovedAt" TIMESTAMP(3),
    "isEmployeeFinalSigned" BOOLEAN NOT NULL DEFAULT false,
    "employeeFinalSignedAt" TIMESTAMP(3),
    "isFinalDivisionApproved" BOOLEAN NOT NULL DEFAULT false,
    "finalDivisionApprovedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeContractRenewal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeContractRenewal_reviewId_key" ON "EmployeeContractRenewal"("reviewId");

-- AddForeignKey
-- ALTER TABLE "EmployeePIP" ADD CONSTRAINT "EmployeePIP_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePIP" ADD CONSTRAINT "EmployeePIP_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PerformanceReview"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeContractRenewal" ADD CONSTRAINT "EmployeeContractRenewal_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeContractRenewal" ADD CONSTRAINT "EmployeeContractRenewal_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PerformanceReview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
