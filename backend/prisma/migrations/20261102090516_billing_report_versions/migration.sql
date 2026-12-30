-- CreateEnum
CREATE TYPE "BillingVersionApprovalStatus" AS ENUM ('NONE', 'REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "BillingReport" ADD COLUMN     "currentVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "rejectedAtStepOrder" INTEGER,
ADD COLUMN     "rejectedAtVersion" INTEGER,
ADD COLUMN     "versionApprovalStatus" "BillingVersionApprovalStatus" NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "BillingReportApproval" ADD COLUMN     "isVersionApproval" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "BillingReportVersion" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "previousVersion" INTEGER,
    "employeeRows" JSONB NOT NULL,
    "dependentRows" JSONB NOT NULL,
    "missingRows" JSONB,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "employeeCount" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingReportVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillingReportVersion_reportId_version_key" ON "BillingReportVersion"("reportId", "version");

-- AddForeignKey
ALTER TABLE "BillingReportVersion" ADD CONSTRAINT "BillingReportVersion_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "BillingReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
