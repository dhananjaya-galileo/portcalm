-- CreateTable
CREATE TABLE "CandidateCoolingPeriod" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "phoneNumber" TEXT,
    "nicOrPassport" TEXT,
    "isPassport" BOOLEAN DEFAULT false,
    "blockedReason" TEXT,
    "blockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blockedUntil" TIMESTAMP(3) NOT NULL,
    "candidateId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateCoolingPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CandidateCoolingPeriod_email_idx" ON "CandidateCoolingPeriod"("email");

-- CreateIndex
CREATE INDEX "CandidateCoolingPeriod_phoneNumber_idx" ON "CandidateCoolingPeriod"("phoneNumber");

-- CreateIndex
CREATE INDEX "CandidateCoolingPeriod_nicOrPassport_idx" ON "CandidateCoolingPeriod"("nicOrPassport");

-- AddForeignKey
ALTER TABLE "CandidateCoolingPeriod" ADD CONSTRAINT "CandidateCoolingPeriod_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
