-- CreateEnum
CREATE TYPE "ArrivalStatus" AS ENUM ('PENDING', 'ARRIVED', 'ARRIVAL_NOT_CONFIRMED');

-- CreateEnum
CREATE TYPE "ArrivalLetterStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'SENT', 'SUPERSEDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ArrivalApplicantType" AS ENUM ('CANDIDATE', 'EMPLOYEE', 'DEPENDANT');

-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "arrivalConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "arrivalConfirmedBy" TEXT,
ADD COLUMN     "arrivalStatus" "ArrivalStatus" DEFAULT 'PENDING',
ADD COLUMN     "arrivalTime" TEXT;

-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "arrivalConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "arrivalConfirmedBy" TEXT,
ADD COLUMN     "arrivalStatus" "ArrivalStatus" DEFAULT 'PENDING',
ADD COLUMN     "arrivalTime" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "arrivalConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "arrivalConfirmedBy" TEXT,
ADD COLUMN     "arrivalStatus" "ArrivalStatus" DEFAULT 'PENDING',
ADD COLUMN     "arrivalTime" TEXT;

-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "arrivalConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "arrivalConfirmedBy" TEXT,
ADD COLUMN     "arrivalStatus" "ArrivalStatus" DEFAULT 'PENDING',
ADD COLUMN     "arrivalTime" TEXT;

-- CreateTable
CREATE TABLE "ArrivalLetter" (
    "id" UUID NOT NULL,
    "letterNo" TEXT,
    "arrivalDate" TIMESTAMP(3) NOT NULL,
    "generatedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "ArrivalLetterStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "isUrgent" BOOLEAN NOT NULL DEFAULT false,
    "pdfKey" TEXT,
    "approvedBy" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "sentTo" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sentCc" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sentBy" TEXT,
    "supersededById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArrivalLetter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArrivalLetterEntry" (
    "id" UUID NOT NULL,
    "arrivalLetterId" UUID NOT NULL,
    "applicantType" "ArrivalApplicantType" NOT NULL,
    "candidateId" TEXT,
    "employeeId" TEXT,
    "dependantVisaImmigrationId" TEXT,
    "fullName" TEXT NOT NULL,
    "passportNumber" TEXT NOT NULL,
    "nationality" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "flightNumber" TEXT,
    "arrivalTime" TEXT,
    "arrivalDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArrivalLetterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArrivalLetterSetting" (
    "id" UUID NOT NULL,
    "dieRecipientEmails" TEXT[] DEFAULT ARRAY['controller@immigration.gov.lk', 'dcports@immigration.gov.lk', 'aoports@immigration.gov.lk', 'hoports@immigration.gov.lk']::TEXT[],
    "internalCcEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dailyCutoffTime" TEXT NOT NULL DEFAULT '17:00',
    "leadDaysForGeneration" INTEGER NOT NULL DEFAULT 3,
    "leExpiringWarningDays" INTEGER NOT NULL DEFAULT 7,
    "letterAddress" TEXT NOT NULL DEFAULT 'The Controller General
Department of Immigration and Emigration
Suhurupaya,
Battaramulla.',
    "signatoryName" TEXT NOT NULL DEFAULT 'Yudesh Gunaratne',
    "signatoryTitle" TEXT NOT NULL DEFAULT 'General Manager - Operations',
    "signatoryPhone" TEXT NOT NULL DEFAULT '077-1939733',
    "hrHotline" TEXT NOT NULL DEFAULT '077-0727152',
    "visaOpsContact" TEXT NOT NULL DEFAULT 'Mr. Gehan Wijesinghe, Assistant Manager - Visa Operations, at 077-0666856',
    "ccLine" TEXT NOT NULL DEFAULT 'Chief Immigration Officer, Bandaranaike International Airport, Katunayake.',
    "approverRoleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArrivalLetterSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArrivalLetterAuditLog" (
    "id" UUID NOT NULL,
    "arrivalLetterId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "actorRole" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArrivalLetterAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ArrivalLetter_arrivalDate_idx" ON "ArrivalLetter"("arrivalDate");

-- CreateIndex
CREATE INDEX "ArrivalLetter_status_idx" ON "ArrivalLetter"("status");

-- CreateIndex
CREATE INDEX "ArrivalLetterEntry_arrivalLetterId_idx" ON "ArrivalLetterEntry"("arrivalLetterId");

-- CreateIndex
CREATE INDEX "ArrivalLetterEntry_candidateId_idx" ON "ArrivalLetterEntry"("candidateId");

-- CreateIndex
CREATE INDEX "ArrivalLetterEntry_employeeId_idx" ON "ArrivalLetterEntry"("employeeId");

-- CreateIndex
CREATE INDEX "ArrivalLetterEntry_dependantVisaImmigrationId_idx" ON "ArrivalLetterEntry"("dependantVisaImmigrationId");

-- CreateIndex
CREATE INDEX "ArrivalLetterAuditLog_arrivalLetterId_idx" ON "ArrivalLetterAuditLog"("arrivalLetterId");

-- AddForeignKey
ALTER TABLE "ArrivalLetterEntry" ADD CONSTRAINT "ArrivalLetterEntry_arrivalLetterId_fkey" FOREIGN KEY ("arrivalLetterId") REFERENCES "ArrivalLetter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalLetterEntry" ADD CONSTRAINT "ArrivalLetterEntry_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalLetterEntry" ADD CONSTRAINT "ArrivalLetterEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalLetterEntry" ADD CONSTRAINT "ArrivalLetterEntry_dependantVisaImmigrationId_fkey" FOREIGN KEY ("dependantVisaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalLetterAuditLog" ADD CONSTRAINT "ArrivalLetterAuditLog_arrivalLetterId_fkey" FOREIGN KEY ("arrivalLetterId") REFERENCES "ArrivalLetter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
