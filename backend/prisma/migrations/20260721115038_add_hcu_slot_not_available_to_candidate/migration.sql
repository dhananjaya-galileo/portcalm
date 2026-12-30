-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "hcuSlotNotAvailable" BOOLEAN DEFAULT false;

-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "hcuSlotNotAvailable" BOOLEAN DEFAULT false;
