-- AlterTable
ALTER TABLE "PcecRequestBatch" ADD COLUMN     "divisionId" UUID;

-- AddForeignKey
ALTER TABLE "PcecRequestBatch" ADD CONSTRAINT "PcecRequestBatch_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
