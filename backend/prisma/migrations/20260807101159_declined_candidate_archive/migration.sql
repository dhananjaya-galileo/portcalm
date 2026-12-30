
-- CreateTable
CREATE TABLE "DeclinedCandidateArchive" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "candidateEmail" TEXT NOT NULL,
    "candidateNicOrPassport" TEXT NOT NULL,
    "candidateFullName" TEXT NOT NULL,
    "candidateSnapshot" JSONB NOT NULL,
    "declinedReason" TEXT NOT NULL,
    "declinedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeclinedCandidateArchive_pkey" PRIMARY KEY ("id")
);


-- CreateIndex
CREATE INDEX "DeclinedCandidateArchive_candidateId_idx" ON "DeclinedCandidateArchive"("candidateId");

-- CreateIndex
CREATE INDEX "DeclinedCandidateArchive_candidateEmail_idx" ON "DeclinedCandidateArchive"("candidateEmail");

-- CreateIndex
CREATE INDEX "DeclinedCandidateArchive_candidateNicOrPassport_idx" ON "DeclinedCandidateArchive"("candidateNicOrPassport");

-- CreateIndex
CREATE INDEX "DeclinedCandidateArchive_createdAt_idx" ON "DeclinedCandidateArchive"("createdAt");

