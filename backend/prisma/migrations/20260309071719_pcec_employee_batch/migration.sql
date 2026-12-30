-- DropForeignKey
ALTER TABLE "PcecRequestBatch" DROP CONSTRAINT "PcecRequestBatch_leBatchId_fkey";

-- DropForeignKey
ALTER TABLE "PcecRequestItem" DROP CONSTRAINT "PcecRequestItem_candidateId_fkey";

-- DropForeignKey
ALTER TABLE "PcecRequestItem" DROP CONSTRAINT "PcecRequestItem_leBatchItemId_fkey";

-- AlterTable
ALTER TABLE "PcecRequestBatch" ALTER COLUMN "leBatchId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "PcecRequestItem" ALTER COLUMN "leBatchItemId" DROP NOT NULL,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "PcecRequestBatch" ADD CONSTRAINT "PcecRequestBatch_leBatchId_fkey" FOREIGN KEY ("leBatchId") REFERENCES "LeBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PcecRequestItem" ADD CONSTRAINT "PcecRequestItem_leBatchItemId_fkey" FOREIGN KEY ("leBatchItemId") REFERENCES "LeBatchItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PcecRequestItem" ADD CONSTRAINT "PcecRequestItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
