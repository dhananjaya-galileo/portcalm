-- AlterTable
ALTER TABLE "CandidateDocument" ADD COLUMN     "visaImmigrationId" TEXT,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "hasPoeaApproval" BOOLEAN DEFAULT false,
ADD COLUMN     "hcuAppointmentConfirm" BOOLEAN DEFAULT false,
ADD COLUMN     "isEntryVisaIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "isHcuCleared" BOOLEAN DEFAULT false,
ADD COLUMN     "isLeVisaIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "isPassportCollected" BOOLEAN DEFAULT false,
ADD COLUMN     "isPassportHandOvered" BOOLEAN DEFAULT false,
ADD COLUMN     "isPcecCleared" BOOLEAN DEFAULT false,
ADD COLUMN     "isRvIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "pcecReferenceNumber" TEXT,
ADD COLUMN     "requestNumber" TEXT;

-- AddForeignKey
ALTER TABLE "CandidateDocument" ADD CONSTRAINT "CandidateDocument_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CandidateVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
