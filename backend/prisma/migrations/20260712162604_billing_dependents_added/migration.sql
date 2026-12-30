/*
  Warnings:

  - A unique constraint covering the columns `[candidateId,dependentVisaImmigrationId,billingPeriodId,billingCategory]` on the table `BillingTransaction` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[employeeId,dependentVisaImmigrationId,billingPeriodId,billingCategory]` on the table `BillingTransaction` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "BillingTransaction_candidateId_billingPeriodId_billingCateg_key";

-- DropIndex
DROP INDEX "BillingTransaction_employeeId_billingPeriodId_billingCatego_key";

-- AlterTable
ALTER TABLE "BillingTransaction" ADD COLUMN     "dependentVisaImmigrationId" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "BillingTransaction_candidateId_dependentVisaImmigrationId_b_key" ON "BillingTransaction"("candidateId", "dependentVisaImmigrationId", "billingPeriodId", "billingCategory");

-- CreateIndex
CREATE UNIQUE INDEX "BillingTransaction_employeeId_dependentVisaImmigrationId_bi_key" ON "BillingTransaction"("employeeId", "dependentVisaImmigrationId", "billingPeriodId", "billingCategory");
