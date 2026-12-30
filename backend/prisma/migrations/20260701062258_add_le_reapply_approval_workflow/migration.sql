-- CreateTable
CREATE TABLE "CandidateLeReapplyRequest" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "newCommencementDate" TIMESTAMP(3) NOT NULL,
    "contractPeriodYears" INTEGER NOT NULL,
    "newContractEndDate" TIMESTAMP(3) NOT NULL,
    "isApplied" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateLeReapplyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CandidateLeReapplyRequest_eventId_key" ON "CandidateLeReapplyRequest"("eventId");

-- AddForeignKey
ALTER TABLE "CandidateLeReapplyRequest" ADD CONSTRAINT "CandidateLeReapplyRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CandidateEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
