-- AlterEnum
ALTER TYPE "LeBatchType" ADD VALUE 'DEPENDANT';

-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "subDivisionId" UUID;

-- AlterTable
ALTER TABLE "LeWorkOrder" ADD COLUMN     "subDivisionId" UUID;

-- AddForeignKey
ALTER TABLE "LeWorkOrder" ADD CONSTRAINT "LeWorkOrder_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatch" ADD CONSTRAINT "LeBatch_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
