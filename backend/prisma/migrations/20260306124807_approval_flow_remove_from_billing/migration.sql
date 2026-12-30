/*
  Warnings:

  - You are about to drop the column `currentLevel` on the `BillingReport` table. All the data in the column will be lost.
  - You are about to drop the `BillingReportApproval` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "BillingReportApproval" DROP CONSTRAINT "BillingReportApproval_billingReportId_fkey";

-- AlterTable
ALTER TABLE "BillingReport" DROP COLUMN "currentLevel";

-- DropTable
DROP TABLE "BillingReportApproval";

-- DropEnum
DROP TYPE "BillingApprovalRole";

-- DropEnum
DROP TYPE "BillingApprovalStatus";
