-- CreateEnum
CREATE TYPE "OfferChangeType" AS ENUM ('DATE_OF_JOINING', 'DESIGNATION', 'SALARY', 'OTHER');

-- AlterEnum
ALTER TYPE "CandidateEventType" ADD VALUE 'OFFER_LETTER_CHANGE_REQUEST';

-- CreateTable
CREATE TABLE "CandidateOfferLetterChangeRequest" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "changeType" "OfferChangeType" NOT NULL,
    "requestedDetails" TEXT NOT NULL,
    "finalJoiningDate" TIMESTAMP(3),
    "finalCommencementDate" TIMESTAMP(3),
    "finalContractEndDate" TIMESTAMP(3),
    "finalDesignationId" TEXT,
    "finalBasicSalary" TEXT,
    "finalOtherNotes" TEXT,
    "finalOtherFieldKey" TEXT,
    "finalOtherFieldValue" TEXT,
    "isApplied" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateOfferLetterChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CandidateOfferLetterChangeRequest_eventId_key" ON "CandidateOfferLetterChangeRequest"("eventId");

-- AddForeignKey
ALTER TABLE "CandidateOfferLetterChangeRequest" ADD CONSTRAINT "CandidateOfferLetterChangeRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CandidateEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
