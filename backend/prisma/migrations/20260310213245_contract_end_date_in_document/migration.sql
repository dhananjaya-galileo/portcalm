-- AlterTable
ALTER TABLE "EmployeeDocument" ADD COLUMN     "contractEndDate" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "EmployeeDocument_employeeId_documentType_contractEndDate_idx" ON "EmployeeDocument"("employeeId", "documentType", "contractEndDate");
