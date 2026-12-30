-- AlterTable
ALTER TABLE "HcuBatchItem" ADD COLUMN     "pettyCashRemarkType" "PettyCashRemarkType";

-- CreateIndex
CREATE INDEX "HcuBatchItem_candidateId_pettyCashRemarkType_idx" ON "HcuBatchItem"("candidateId", "pettyCashRemarkType");
