-- CreateEnum
CREATE TYPE "EmployeeChangeRequestType" AS ENUM ('BILLING_DATA', 'REJOIN_ADD', 'REJOIN_UPDATE', 'INTERNAL_TRANSFER_ADD', 'INTERNAL_TRANSFER_UPDATE', 'HEALTH_CHECK_HISTORY_ADD', 'HEALTH_CHECK_HISTORY_UPDATE');

-- CreateEnum
CREATE TYPE "EmployeeChangeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "EmployeeChangeRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "changeType" "EmployeeChangeRequestType" NOT NULL,
    "targetRecordId" TEXT,
    "payload" JSONB NOT NULL,
    "previousValues" JSONB,
    "status" "EmployeeChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" UUID NOT NULL,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeChangeRequest_status_createdAt_idx" ON "EmployeeChangeRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "EmployeeChangeRequest_employeeId_status_idx" ON "EmployeeChangeRequest"("employeeId", "status");

-- CreateIndex
CREATE INDEX "EmployeeChangeRequest_requestedById_status_idx" ON "EmployeeChangeRequest"("requestedById", "status");

-- AddForeignKey
ALTER TABLE "EmployeeChangeRequest" ADD CONSTRAINT "EmployeeChangeRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeChangeRequest" ADD CONSTRAINT "EmployeeChangeRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeChangeRequest" ADD CONSTRAINT "EmployeeChangeRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
