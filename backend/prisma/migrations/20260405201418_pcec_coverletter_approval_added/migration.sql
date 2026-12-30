-- CreateEnum
CREATE TYPE "PcecApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "PcecCoverLetterApproval" (
    "id" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "divisionCode" TEXT NOT NULL,
    "subdivisionCode" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" "PcecApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PcecCoverLetterApproval_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PcecCoverLetterApproval_candidateId_key" ON "PcecCoverLetterApproval"("candidateId");

-- CreateIndex
CREATE INDEX "PcecCoverLetterApproval_divisionCode_subdivisionCode_idx" ON "PcecCoverLetterApproval"("divisionCode", "subdivisionCode");

-- CreateIndex
CREATE INDEX "PcecCoverLetterApproval_status_idx" ON "PcecCoverLetterApproval"("status");

-- AddForeignKey
ALTER TABLE "PcecCoverLetterApproval" ADD CONSTRAINT "PcecCoverLetterApproval_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
