/*
  Warnings:

  - A unique constraint covering the columns `[employeeId]` on the table `HcuBatchItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "HcuBatchItem" DROP CONSTRAINT "HcuBatchItem_candidateId_fkey";

-- AlterTable
ALTER TABLE "HcuBatchItem" ADD COLUMN     "employeeId" TEXT,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "HcuBatchItem_employeeId_key" ON "HcuBatchItem"("employeeId");

-- AddForeignKey
ALTER TABLE "HcuBatchItem" ADD CONSTRAINT "HcuBatchItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuBatchItem" ADD CONSTRAINT "HcuBatchItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
