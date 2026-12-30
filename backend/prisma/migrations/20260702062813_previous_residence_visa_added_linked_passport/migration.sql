-- AlterTable
ALTER TABLE "EmployeePreviousResidenceVisa" ADD COLUMN     "passportDateExpiry" TIMESTAMP(3),
ADD COLUMN     "passportDateIssued" TIMESTAMP(3),
ADD COLUMN     "passportNumber" TEXT,
ADD COLUMN     "passportPlaceIssued" TEXT;
