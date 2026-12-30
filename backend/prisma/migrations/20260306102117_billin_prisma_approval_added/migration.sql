/*
  Warnings:

  - Added the required column `divisionCode` to the `BillingTransaction` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "BillingReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BillingApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BillingApprovalRole" AS ENUM ('PAYROLL_TEAM', 'PAYROLL_REVIEWER', 'VISA_TEAM_HEAD', 'DIVISION_HEAD', 'SENIOR_MANAGER_HR');

-- AlterTable
ALTER TABLE "BillingTransaction" ADD COLUMN     "divisionCode" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "BillingReport" (
    "id" TEXT NOT NULL,
    "billingPeriodId" TEXT NOT NULL,
    "divisionCode" TEXT NOT NULL,
    "billingCategory" "BillingCategory" NOT NULL,
    "status" "BillingReportStatus" NOT NULL DEFAULT 'DRAFT',
    "currentLevel" INTEGER NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "employeeCount" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "submittedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingReportApproval" (
    "id" TEXT NOT NULL,
    "billingReportId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "role" "BillingApprovalRole" NOT NULL,
    "status" "BillingApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectedBy" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingReportApproval_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingReport_divisionCode_billingPeriodId_idx" ON "BillingReport"("divisionCode", "billingPeriodId");

-- CreateIndex
CREATE INDEX "BillingReport_status_idx" ON "BillingReport"("status");

-- CreateIndex
CREATE UNIQUE INDEX "BillingReport_billingPeriodId_divisionCode_billingCategory_key" ON "BillingReport"("billingPeriodId", "divisionCode", "billingCategory");

-- CreateIndex
CREATE INDEX "BillingReportApproval_billingReportId_idx" ON "BillingReportApproval"("billingReportId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingReportApproval_billingReportId_level_key" ON "BillingReportApproval"("billingReportId", "level");

-- CreateIndex
CREATE INDEX "BillingTransaction_divisionCode_billingPeriodId_billingCate_idx" ON "BillingTransaction"("divisionCode", "billingPeriodId", "billingCategory");

-- AddForeignKey
ALTER TABLE "BillingReport" ADD CONSTRAINT "BillingReport_billingPeriodId_fkey" FOREIGN KEY ("billingPeriodId") REFERENCES "BillingPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingReportApproval" ADD CONSTRAINT "BillingReportApproval_billingReportId_fkey" FOREIGN KEY ("billingReportId") REFERENCES "BillingReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
