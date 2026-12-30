-- CreateEnum
CREATE TYPE "RuleStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "DeductionMode" AS ENUM ('NO_DEDUCTION', 'PER_MINUTE', 'FIXED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PayrollStatus" ADD VALUE 'COMPLIANCE_REVIEW';
ALTER TYPE "PayrollStatus" ADD VALUE 'DIVISION_REVIEW';
ALTER TYPE "PayrollStatus" ADD VALUE 'PAYROLL_HEAD_REVIEW';
ALTER TYPE "PayrollStatus" ADD VALUE 'HR_HEAD_REVIEW';

-- AlterTable
ALTER TABLE "Payroll" ADD COLUMN     "ruleId" TEXT;

-- AlterTable
ALTER TABLE "PayrollAttendance" ADD COLUMN     "daysAbsent" INTEGER,
ADD COLUMN     "daysPresent" INTEGER,
ADD COLUMN     "earlyMinutes" INTEGER,
ADD COLUMN     "lateMinutes" INTEGER,
ADD COLUMN     "leavePaid" INTEGER,
ADD COLUMN     "leaveUnpaid" INTEGER;

-- CreateTable
CREATE TABLE "PayrollApproval" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "stage" "PayrollStatus" NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actorId" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollAdjustment" (
    "id" TEXT NOT NULL,
    "payrollId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" TEXT NOT NULL,
    "newValue" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "adjustedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DivisionPayrollRule" (
    "id" TEXT NOT NULL,
    "divisionCode" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "RuleStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "otMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    "doubleOtMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "phMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    "edpMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "workingDaysPerMonth" INTEGER NOT NULL DEFAULT 30,
    "workingHoursPerMonth" INTEGER NOT NULL DEFAULT 240,
    "gracePeriodMinutes" INTEGER NOT NULL DEFAULT 0,
    "lateDeductionMode" "DeductionMode" NOT NULL DEFAULT 'NO_DEDUCTION',
    "lateDeductionValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "earlyDeductionMode" "DeductionMode" NOT NULL DEFAULT 'NO_DEDUCTION',
    "earlyDeductionValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "epfEmployeeRate" DOUBLE PRECISION NOT NULL DEFAULT 0.08,
    "epfEmployerRate" DOUBLE PRECISION NOT NULL DEFAULT 0.12,
    "etfEmployerRate" DOUBLE PRECISION NOT NULL DEFAULT 0.03,
    "roundingMode" TEXT NOT NULL DEFAULT 'HALF_UP',
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "rejectedBy" TEXT,
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DivisionPayrollRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankFile" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileVersion" INTEGER NOT NULL,
    "bankName" TEXT,
    "generatedBy" TEXT NOT NULL,
    "filePath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PayrollApproval_cycleId_idx" ON "PayrollApproval"("cycleId");

-- CreateIndex
CREATE INDEX "PayrollAdjustment_payrollId_idx" ON "PayrollAdjustment"("payrollId");

-- CreateIndex
CREATE INDEX "DivisionPayrollRule_divisionCode_status_idx" ON "DivisionPayrollRule"("divisionCode", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DivisionPayrollRule_divisionCode_version_key" ON "DivisionPayrollRule"("divisionCode", "version");

-- CreateIndex
CREATE INDEX "BankFile_cycleId_idx" ON "BankFile"("cycleId");

-- AddForeignKey
ALTER TABLE "PayrollApproval" ADD CONSTRAINT "PayrollApproval_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "PayrollCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payroll" ADD CONSTRAINT "Payroll_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "DivisionPayrollRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "Payroll"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankFile" ADD CONSTRAINT "BankFile_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "PayrollCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
