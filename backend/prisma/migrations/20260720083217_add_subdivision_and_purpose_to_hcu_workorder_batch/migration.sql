/*
  Warnings:

  - A unique constraint covering the columns `[divisionId,subDivisionId]` on the table `HcuWorkOrder` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "HcuBatchPurpose" AS ENUM ('ONBOARDING', 'RENEWAL');

-- AlterEnum
ALTER TYPE "HcuBatchType" ADD VALUE 'DEPENDANT';

-- DropIndex
DROP INDEX "HcuWorkOrder_divisionId_key";

-- AlterTable
ALTER TABLE "HcuBatch" ADD COLUMN     "purpose" "HcuBatchPurpose" NOT NULL DEFAULT 'ONBOARDING',
ADD COLUMN     "subDivisionId" UUID;

-- AlterTable
ALTER TABLE "HcuWorkOrder" ADD COLUMN     "subDivisionId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "HcuWorkOrder_divisionId_subDivisionId_key" ON "HcuWorkOrder"("divisionId", "subDivisionId");

-- AddForeignKey
ALTER TABLE "HcuWorkOrder" ADD CONSTRAINT "HcuWorkOrder_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuBatch" ADD CONSTRAINT "HcuBatch_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
