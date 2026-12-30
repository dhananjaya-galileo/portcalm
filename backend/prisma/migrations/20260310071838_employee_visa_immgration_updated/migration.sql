-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "hasPoeaApproval" BOOLEAN DEFAULT false,
ADD COLUMN     "hcuAppointmentConfirm" BOOLEAN DEFAULT false,
ADD COLUMN     "isEntryVisaIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "isHcuCleared" BOOLEAN DEFAULT false,
ADD COLUMN     "isLeVisaIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "isPassportCollected" BOOLEAN DEFAULT false,
ADD COLUMN     "isPassportHandOvered" BOOLEAN DEFAULT false,
ADD COLUMN     "isPcecCleared" BOOLEAN DEFAULT false,
ADD COLUMN     "isRvIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "pcecReferenceNumber" TEXT,
ADD COLUMN     "requestNumber" TEXT;
