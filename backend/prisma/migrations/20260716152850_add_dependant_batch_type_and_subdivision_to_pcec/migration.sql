-- AlterEnum
ALTER TYPE "PcecBatchType" ADD VALUE 'DEPENDANT';

-- AlterTable
ALTER TABLE "PcecRequestBatch" ADD COLUMN     "subDivisionId" UUID;

-- AddForeignKey
ALTER TABLE "PcecRequestBatch" ADD CONSTRAINT "PcecRequestBatch_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
