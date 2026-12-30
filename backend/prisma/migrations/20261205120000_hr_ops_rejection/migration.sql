-- AlterEnum
ALTER TYPE "OfficialLetterStatus" ADD VALUE 'REJECTED';

-- AlterTable
ALTER TABLE "OfficialLetterRequest" ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedBy" TEXT,
ADD COLUMN     "rejectedByRole" TEXT,
ADD COLUMN     "rejectionReason" TEXT;

-- CreateTable
CREATE TABLE "OnboardingAllowanceRejection" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "rejectedBy" TEXT NOT NULL,
    "rejectedByRole" TEXT NOT NULL,
    "rejectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,

    CONSTRAINT "OnboardingAllowanceRejection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OnboardingAllowanceRejection_candidateId_closedAt_idx" ON "OnboardingAllowanceRejection"("candidateId", "closedAt");

