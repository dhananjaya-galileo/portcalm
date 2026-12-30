-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "arrivalDateTime" TIMESTAMP(3),
ADD COLUMN     "arrivalLocation" TEXT,
ADD COLUMN     "departureDateTime" TIMESTAMP(3),
ADD COLUMN     "departureLocation" TEXT,
ADD COLUMN     "flightNumber" TEXT;
