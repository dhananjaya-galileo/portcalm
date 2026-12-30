/*
  Warnings:

  - The values [COMPLIANCE_REVIEW,DIVISION_REVIEW,HR_HEAD_REVIEW] on the enum `PayrollStatus` will be removed. If these variants are still used in the database, this will fail.
  - Added the required column `updatedAt` to the `PayrollAttendance` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ChecklistItem" AS ENUM ('RECRUITMENT_CHANGES', 'RESIGNATION_TERMINATION', 'MASTER_DATA_UPDATES', 'SALARY_INCREMENTS', 'ALLOWANCE_CHANGES', 'LOAN_DEDUCTIONS');

-- CreateEnum
CREATE TYPE "ChecklistStatus" AS ENUM ('PENDING', 'VERIFIED', 'FLAGGED');

-- AlterEnum
BEGIN;
CREATE TYPE "PayrollStatus_new" AS ENUM ('DRAFT', 'ATTENDANCE_REVIEW', 'PAYROLL_PROCESSING', 'DIVISION_HEAD_REVIEW', 'PAYROLL_HEAD_REVIEW', 'SENIOR_MANAGER_REVIEW', 'FINANCE_CONTROLLER_REVIEW', 'CEO_REVIEW', 'APPROVED', 'PAID');
ALTER TABLE "public"."PayrollCycle" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "PayrollCycle" ALTER COLUMN "status" TYPE "PayrollStatus_new" USING ("status"::text::"PayrollStatus_new");
ALTER TABLE "PayrollApproval" ALTER COLUMN "stage" TYPE "PayrollStatus_new" USING ("stage"::text::"PayrollStatus_new");
ALTER TYPE "PayrollStatus" RENAME TO "PayrollStatus_old";
ALTER TYPE "PayrollStatus_new" RENAME TO "PayrollStatus";
DROP TYPE "public"."PayrollStatus_old";
ALTER TABLE "PayrollCycle" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
COMMIT;

-- AlterTable
ALTER TABLE "PayrollAttendance" ADD COLUMN     "loanDeduction" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "PayrollReviewerAssignment" (
    "id" TEXT NOT NULL,
    "subdivisionCode" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "assignedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollReviewerAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollReviewChecklist" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "item" "ChecklistItem" NOT NULL,
    "status" "ChecklistStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollReviewChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayrollReviewerAssignment_subdivisionCode_key" ON "PayrollReviewerAssignment"("subdivisionCode");

-- CreateIndex
CREATE INDEX "PayrollReviewChecklist_cycleId_idx" ON "PayrollReviewChecklist"("cycleId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollReviewChecklist_cycleId_item_key" ON "PayrollReviewChecklist"("cycleId", "item");

-- AddForeignKey
ALTER TABLE "PayrollReviewChecklist" ADD CONSTRAINT "PayrollReviewChecklist_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "PayrollCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
