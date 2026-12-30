/*
  Warnings:

  - A unique constraint covering the columns `[batchId,employeeId]` on the table `RvBatchItem` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "RvBatchItem" ADD COLUMN     "pettyCashRemarkType" "PettyCashRemarkType";

-- CreateIndex
CREATE INDEX "RvBatchItem_employeeId_idx" ON "RvBatchItem"("employeeId");

-- CreateIndex
CREATE INDEX "RvBatchItem_employeeId_pettyCashRemarkType_idx" ON "RvBatchItem"("employeeId", "pettyCashRemarkType");

-- CreateIndex
CREATE UNIQUE INDEX "RvBatchItem_batchId_employeeId_key" ON "RvBatchItem"("batchId", "employeeId");
