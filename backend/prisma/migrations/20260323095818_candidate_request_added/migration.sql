-- CreateTable
CREATE TABLE "CandidateRestampRequest" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "passportNumber" TEXT NOT NULL,
    "passportFullName" TEXT NOT NULL,
    "passportNationality" TEXT NOT NULL,
    "passportPlaceIssued" TEXT NOT NULL,
    "passportDateIssued" TIMESTAMP(3) NOT NULL,
    "passportDateExpiry" TIMESTAMP(3) NOT NULL,
    "passportComments" TEXT,
    "documentFileKey" TEXT,
    "documentFileName" TEXT,
    "documentFileSize" INTEGER,
    "documentMimeType" TEXT,
    "isApplied" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateRestampRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CandidateRestampRequest_eventId_idx" ON "CandidateRestampRequest"("eventId");

-- CreateIndex
CREATE INDEX "CandidateRestampRequest_visaImmigrationId_idx" ON "CandidateRestampRequest"("visaImmigrationId");

-- AddForeignKey
ALTER TABLE "CandidateRestampRequest" ADD CONSTRAINT "CandidateRestampRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CandidateEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateRestampRequest" ADD CONSTRAINT "CandidateRestampRequest_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "CandidateVisaImmigration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
