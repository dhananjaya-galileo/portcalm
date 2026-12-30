/*
  Warnings:

  - A unique constraint covering the columns `[batchId,employeeId]` on the table `LeBatchItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "LeBatchItem" DROP CONSTRAINT "LeBatchItem_candidateId_fkey";

-- AlterTable
ALTER TABLE "LeBatchItem" ALTER COLUMN "candidateId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "LeBatchItem_batchId_employeeId_key" ON "LeBatchItem"("batchId", "employeeId");

-- AddForeignKey
ALTER TABLE "LeBatchItem" ADD CONSTRAINT "LeBatchItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
