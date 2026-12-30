/*
  Warnings:

  - You are about to drop the column `employeeId` on the `BillingTransaction` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[candidateId,billingPeriodId,billingCategory]` on the table `BillingTransaction` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `candidateId` to the `BillingTransaction` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "BillingTransaction" DROP CONSTRAINT "BillingTransaction_employeeId_fkey";

-- DropIndex
DROP INDEX "BillingTransaction_employeeId_billingPeriodId_billingCatego_key";

-- DropIndex
DROP INDEX "BillingTransaction_employeeId_idx";

-- AlterTable
ALTER TABLE "BillingTransaction" DROP COLUMN "employeeId",
ADD COLUMN     "candidateId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "BillingTransaction_candidateId_idx" ON "BillingTransaction"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingTransaction_candidateId_billingPeriodId_billingCateg_key" ON "BillingTransaction"("candidateId", "billingPeriodId", "billingCategory");

-- AddForeignKey
ALTER TABLE "BillingTransaction" ADD CONSTRAINT "BillingTransaction_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
