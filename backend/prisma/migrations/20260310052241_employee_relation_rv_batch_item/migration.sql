/*
  Warnings:

  - A unique constraint covering the columns `[employeeId]` on the table `RvBatchItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "RvBatchItem" DROP CONSTRAINT "RvBatchItem_candidateId_fkey";

-- AlterTable
ALTER TABLE "RvBatchItem" ADD COLUMN     "employeeId" TEXT,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "RvBatchItem_employeeId_key" ON "RvBatchItem"("employeeId");

-- AddForeignKey
ALTER TABLE "RvBatchItem" ADD CONSTRAINT "RvBatchItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatchItem" ADD CONSTRAINT "RvBatchItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
