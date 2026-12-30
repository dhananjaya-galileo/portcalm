-- CreateEnum
CREATE TYPE "PettyCashRemarkType" AS ENUM ('REOPENED_BEFORE_GENERATION', 'REOPENED_BEFORE_ISSUANCE', 'EXCLUDED_BEFORE_GENERATION', 'EXCLUDED_BEFORE_ISSUANCE', 'PENDING_SETTLEMENT_RETURN');

-- AlterTable
ALTER TABLE "LeBatchItem" ADD COLUMN     "pettyCashRemarkType" "PettyCashRemarkType";

-- CreateIndex
CREATE INDEX "LeBatchItem_candidateId_idx" ON "LeBatchItem"("candidateId");

-- CreateIndex
CREATE INDEX "LeBatchItem_candidateId_pettyCashRemarkType_idx" ON "LeBatchItem"("candidateId", "pettyCashRemarkType");
