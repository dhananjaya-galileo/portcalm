-- CreateEnum
CREATE TYPE "VisaPenaltyType" AS ENUM ('RV', 'RRV');

-- CreateEnum
CREATE TYPE "VisaPenaltyStatus" AS ENUM ('ACTIVE', 'WAIVED');

-- CreateEnum
CREATE TYPE "VisaPenaltyWaiverReason" AS ENUM ('VISA_TEAM_DELAY', 'PCEC_DELAY');

-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "passportDieSubmissionDate" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "VisaPenalty" (
    "id" UUID NOT NULL,
    "visaImmigrationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "penaltyType" "VisaPenaltyType" NOT NULL,
    "status" "VisaPenaltyStatus" NOT NULL DEFAULT 'ACTIVE',
    "arrivalDate" TIMESTAMP(3),
    "passportAcknowledgementDate" TIMESTAMP(3),
    "passportDieSubmissionDate" TIMESTAMP(3) NOT NULL,
    "visaExpiryDate" TIMESTAMP(3),
    "overdueDays" INTEGER NOT NULL,
    "penaltyAmount" DOUBLE PRECISION NOT NULL,
    "isAmountOverridden" BOOLEAN NOT NULL DEFAULT false,
    "suggestedWaiverReason" "VisaPenaltyWaiverReason",
    "remarks" TEXT,
    "waivedBy" UUID,
    "waivedAt" TIMESTAMP(3),
    "isBilled" BOOLEAN NOT NULL DEFAULT false,
    "billedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisaPenalty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VisaPenalty_employeeId_idx" ON "VisaPenalty"("employeeId");

-- CreateIndex
CREATE INDEX "VisaPenalty_status_isBilled_idx" ON "VisaPenalty"("status", "isBilled");

-- CreateIndex
CREATE UNIQUE INDEX "VisaPenalty_visaImmigrationId_penaltyType_visaExpiryDate_key" ON "VisaPenalty"("visaImmigrationId", "penaltyType", "visaExpiryDate");

-- AddForeignKey
ALTER TABLE "VisaPenalty" ADD CONSTRAINT "VisaPenalty_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisaPenalty" ADD CONSTRAINT "VisaPenalty_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisaPenalty" ADD CONSTRAINT "VisaPenalty_waivedBy_fkey" FOREIGN KEY ("waivedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

