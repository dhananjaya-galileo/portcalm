/*
  Warnings:

  - A unique constraint covering the columns `[billingPeriodId,divisionCode,subdivisionCode,billingCategory]` on the table `BillingReport` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "BillingReport_billingPeriodId_divisionCode_billingCategory_key";

-- DropIndex
DROP INDEX "BillingReport_divisionCode_billingPeriodId_idx";

-- AlterTable
ALTER TABLE "BillingReport" ADD COLUMN     "subdivisionCode" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "BillingReport_divisionCode_subdivisionCode_billingPeriodId_idx" ON "BillingReport"("divisionCode", "subdivisionCode", "billingPeriodId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingReport_billingPeriodId_divisionCode_subdivisionCode__key" ON "BillingReport"("billingPeriodId", "divisionCode", "subdivisionCode", "billingCategory");
