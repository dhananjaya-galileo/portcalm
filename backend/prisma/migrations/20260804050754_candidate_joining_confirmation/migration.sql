-- CreateTable
CREATE TABLE "CandidateJoiningConfirmation" (
    "id" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "divisionHeadConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "divisionHeadConfirmedAt" TIMESTAMP(3),
    "divisionHeadConfirmedBy" TEXT,
    "hrbpConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "hrbpConfirmedAt" TIMESTAMP(3),
    "hrbpConfirmedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateJoiningConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CandidateJoiningConfirmation_candidateId_key" ON "CandidateJoiningConfirmation"("candidateId");

-- AddForeignKey
ALTER TABLE "CandidateJoiningConfirmation" ADD CONSTRAINT "CandidateJoiningConfirmation_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
