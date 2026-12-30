-- CreateEnum
CREATE TYPE "BillingApprovalFlowType" AS ENUM ('LEP', 'RVP', 'ONB', 'HRM', 'HR_REVENUE');

-- CreateEnum
CREATE TYPE "BillingApprovalAction" AS ENUM ('APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "BillingReportStatus" ADD VALUE 'IN_PROGRESS';

-- AlterTable
ALTER TABLE "BillingReport" ADD COLUMN     "currentStepOrder" INTEGER,
ADD COLUMN     "rejectionReason" TEXT;

-- CreateTable
CREATE TABLE "BillingReportApproval" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "stepLabel" TEXT NOT NULL,
    "action" "BillingApprovalAction" NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approverName" TEXT,
    "approverRole" TEXT,
    "signatureData" TEXT,
    "notes" TEXT,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingReportApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingApprovalFlowStep" (
    "id" TEXT NOT NULL,
    "flowType" "BillingApprovalFlowType" NOT NULL,
    "order" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "allowedRoles" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingApprovalFlowStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingReportApproval_reportId_idx" ON "BillingReportApproval"("reportId");

-- CreateIndex
CREATE INDEX "BillingReportApproval_approvedById_idx" ON "BillingReportApproval"("approvedById");

-- CreateIndex
CREATE INDEX "BillingApprovalFlowStep_flowType_idx" ON "BillingApprovalFlowStep"("flowType");

-- CreateIndex
CREATE UNIQUE INDEX "BillingApprovalFlowStep_flowType_order_key" ON "BillingApprovalFlowStep"("flowType", "order");

-- AddForeignKey
ALTER TABLE "BillingReportApproval" ADD CONSTRAINT "BillingReportApproval_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "BillingReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
