-- CreateTable
CREATE TABLE "EmployeeRestampRequest" (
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

    CONSTRAINT "EmployeeRestampRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeRestampRequest_eventId_idx" ON "EmployeeRestampRequest"("eventId");

-- CreateIndex
CREATE INDEX "EmployeeRestampRequest_visaImmigrationId_idx" ON "EmployeeRestampRequest"("visaImmigrationId");

-- AddForeignKey
ALTER TABLE "EmployeeRestampRequest" ADD CONSTRAINT "EmployeeRestampRequest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "EmployeeEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeRestampRequest" ADD CONSTRAINT "EmployeeRestampRequest_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
