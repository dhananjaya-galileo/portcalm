-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EmployeeChangeRequestType" ADD VALUE 'BILLING_VISA_DATA';
ALTER TYPE "EmployeeChangeRequestType" ADD VALUE 'CANDIDATE_LE_HISTORY';

-- AlterTable
ALTER TABLE "EmployeeChangeRequest" ADD COLUMN     "approverRole" TEXT NOT NULL DEFAULT 'PAYROLL_HEAD',
ADD COLUMN     "candidateId" TEXT,
ALTER COLUMN "employeeId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "EmployeeChangeRequest_candidateId_status_idx" ON "EmployeeChangeRequest"("candidateId", "status");

-- CreateIndex
CREATE INDEX "EmployeeChangeRequest_approverRole_status_idx" ON "EmployeeChangeRequest"("approverRole", "status");

-- AddForeignKey
ALTER TABLE "EmployeeChangeRequest" ADD CONSTRAINT "EmployeeChangeRequest_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
