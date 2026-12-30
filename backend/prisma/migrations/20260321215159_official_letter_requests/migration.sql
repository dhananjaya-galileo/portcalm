-- CreateEnum
CREATE TYPE "OfficialLetterType" AS ENUM ('EMPLOYMENT_LETTER', 'SALARY_CONFIRMATION', 'SERVICE_LETTER', 'EXPERIENCE_LETTER', 'NOC_LETTER');

-- CreateEnum
CREATE TYPE "OfficialLetterStatus" AS ENUM ('PENDING', 'COMPLETED');

-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "airMailNumber" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "airMailNumber" TEXT;

-- CreateTable
CREATE TABLE "OfficialLetterRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "divisionCode" TEXT NOT NULL,
    "subdivisionCode" TEXT NOT NULL,
    "letterType" "OfficialLetterType" NOT NULL,
    "reason" TEXT,
    "status" "OfficialLetterStatus" NOT NULL DEFAULT 'PENDING',
    "fileKey" TEXT,
    "fileName" TEXT,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "uploadedBy" TEXT,
    "uploadedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficialLetterRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OfficialLetterRequest_employeeId_idx" ON "OfficialLetterRequest"("employeeId");

-- CreateIndex
CREATE INDEX "OfficialLetterRequest_divisionCode_subdivisionCode_idx" ON "OfficialLetterRequest"("divisionCode", "subdivisionCode");

-- CreateIndex
CREATE INDEX "OfficialLetterRequest_status_idx" ON "OfficialLetterRequest"("status");

-- AddForeignKey
ALTER TABLE "OfficialLetterRequest" ADD CONSTRAINT "OfficialLetterRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceReview" ADD CONSTRAINT "PerformanceReview_recommendedDesignationId_fkey" FOREIGN KEY ("recommendedDesignationId") REFERENCES "Designation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeConfirmation" ADD CONSTRAINT "EmployeeConfirmation_recommendedDesignationId_fkey" FOREIGN KEY ("recommendedDesignationId") REFERENCES "Designation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePIP" ADD CONSTRAINT "EmployeePIP_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
