-- AlterEnum
ALTER TYPE "OfferChangeType" ADD VALUE 'CONTRACT_PERIOD';

-- AlterTable
ALTER TABLE "CandidateOfferLetterChangeRequest" ADD COLUMN "previousFormState" JSONB,
ADD COLUMN "previousCandidateData" JSONB,
ADD COLUMN "rejectionReason" TEXT,
ADD COLUMN "rejectedBy" UUID,
ADD COLUMN "rejectedAt" TIMESTAMP(3);

