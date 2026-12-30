-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "airMailNumber" TEXT,
ADD COLUMN     "arrivalDateTime" TIMESTAMP(3),
ADD COLUMN     "arrivalLocation" TEXT,
ADD COLUMN     "departureDateTime" TIMESTAMP(3),
ADD COLUMN     "departureLocation" TEXT,
ADD COLUMN     "flightNumber" TEXT;
