-- AlterTable
ALTER TABLE "CandidateLeHistory" ADD COLUMN     "visaImmigrationId" TEXT;

-- AlterTable
ALTER TABLE "EmployeeLeHistory" ADD COLUMN     "visaImmigrationId" TEXT;

-- CreateIndex
CREATE INDEX "CandidateLeHistory_visaImmigrationId_idx" ON "CandidateLeHistory"("visaImmigrationId");

-- CreateIndex
CREATE INDEX "EmployeeLeHistory_visaImmigrationId_idx" ON "EmployeeLeHistory"("visaImmigrationId");

-- AddForeignKey
ALTER TABLE "EmployeeLeHistory" ADD CONSTRAINT "EmployeeLeHistory_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateLeHistory" ADD CONSTRAINT "CandidateLeHistory_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CandidateVisaImmigration"("id") ON DELETE SET NULL ON UPDATE CASCADE;
