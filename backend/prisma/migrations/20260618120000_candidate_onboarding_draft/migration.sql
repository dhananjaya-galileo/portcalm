-- CreateEnum
CREATE TYPE "OnboardingDraftStatus" AS ENUM ('ACTIVE', 'SUBMITTED', 'DISCARDED');

-- CreateTable
CREATE TABLE "CandidateOnboardingDraft" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "formData" JSONB NOT NULL DEFAULT '{}',
    "currentStep" TEXT NOT NULL DEFAULT 'personal',
    "completedSteps" JSONB NOT NULL DEFAULT '[]',
    "partiallyFilledSteps" JSONB NOT NULL DEFAULT '[]',
    "uiState" JSONB,
    "status" "OnboardingDraftStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastSavedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CandidateOnboardingDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateOnboardingDraftDocument" (
    "id" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "fieldName" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "relationWithCandidate" TEXT,
    "memberName" TEXT,
    "uploadedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateOnboardingDraftDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CandidateOnboardingDraft_userId_key" ON "CandidateOnboardingDraft"("userId");

-- CreateIndex
CREATE INDEX "CandidateOnboardingDraft_status_lastSavedAt_idx" ON "CandidateOnboardingDraft"("status", "lastSavedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateOnboardingDraftDocument_fileKey_key" ON "CandidateOnboardingDraftDocument"("fileKey");

-- CreateIndex
CREATE INDEX "CandidateOnboardingDraftDocument_draftId_idx" ON "CandidateOnboardingDraftDocument"("draftId");

-- CreateIndex
CREATE INDEX "CandidateOnboardingDraftDocument_draftId_fieldName_idx" ON "CandidateOnboardingDraftDocument"("draftId", "fieldName");

-- CreateIndex
CREATE INDEX "CandidateOnboardingDraftDocument_draftId_documentType_idx" ON "CandidateOnboardingDraftDocument"("draftId", "documentType");

-- AddForeignKey
ALTER TABLE "CandidateOnboardingDraft" ADD CONSTRAINT "CandidateOnboardingDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateOnboardingDraftDocument" ADD CONSTRAINT "CandidateOnboardingDraftDocument_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "CandidateOnboardingDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
