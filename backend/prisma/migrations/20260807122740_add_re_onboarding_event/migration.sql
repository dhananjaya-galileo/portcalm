-- AlterEnum
ALTER TYPE "CandidateEventType" ADD VALUE 'RE_ONBOARDING';

-- CreateTable
CREATE TABLE "CandidateReOnboardingRequest" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "isApplied" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateReOnboardingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CandidateReOnboardingRequest_eventId_key" ON "CandidateReOnboardingRequest"("eventId");

-- AddForeignKey
ALTER TABLE "CandidateReOnboardingRequest" ADD CONSTRAINT "CandidateReOnboardingRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CandidateEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
