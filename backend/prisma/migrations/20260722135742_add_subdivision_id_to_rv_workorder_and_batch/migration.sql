-- AlterTable
ALTER TABLE "RvBatch" ADD COLUMN     "subdivisionId" UUID;

-- AlterTable
ALTER TABLE "RvWorkOrder" ADD COLUMN     "subdivisionId" UUID;

-- AddForeignKey
ALTER TABLE "RvWorkOrder" ADD CONSTRAINT "RvWorkOrder_subdivisionId_fkey" FOREIGN KEY ("subdivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatch" ADD CONSTRAINT "RvBatch_subdivisionId_fkey" FOREIGN KEY ("subdivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
