/*
  Warnings:

  - A unique constraint covering the columns `[employeeId,billingPeriodId,billingCategory]` on the table `BillingTransaction` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "BillingTransaction" ADD COLUMN     "employeeId" TEXT,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "BillingTransaction_employeeId_idx" ON "BillingTransaction"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingTransaction_employeeId_billingPeriodId_billingCatego_key" ON "BillingTransaction"("employeeId", "billingPeriodId", "billingCategory");

-- AddForeignKey
ALTER TABLE "BillingTransaction" ADD CONSTRAINT "BillingTransaction_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
