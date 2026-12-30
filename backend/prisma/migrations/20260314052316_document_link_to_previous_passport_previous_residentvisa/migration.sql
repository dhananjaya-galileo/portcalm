-- AlterTable
ALTER TABLE "EmployeeDocument" ADD COLUMN     "previousPassportId" TEXT,
ADD COLUMN     "previousResidenceVisaId" TEXT;

-- CreateIndex
CREATE INDEX "EmployeeDocument_previousPassportId_idx" ON "EmployeeDocument"("previousPassportId");

-- CreateIndex
CREATE INDEX "EmployeeDocument_previousResidenceVisaId_idx" ON "EmployeeDocument"("previousResidenceVisaId");

-- AddForeignKey
ALTER TABLE "EmployeeDocument" ADD CONSTRAINT "EmployeeDocument_previousPassportId_fkey" FOREIGN KEY ("previousPassportId") REFERENCES "EmployeePreviousPassport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDocument" ADD CONSTRAINT "EmployeeDocument_previousResidenceVisaId_fkey" FOREIGN KEY ("previousResidenceVisaId") REFERENCES "EmployeePreviousResidenceVisa"("id") ON DELETE CASCADE ON UPDATE CASCADE;
