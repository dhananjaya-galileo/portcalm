-- CreateEnum
CREATE TYPE "PIPStatus" AS ENUM ('ACTIVE', 'SUCCESS', 'FAILED', 'EXTENDED', 'CLOSED');

-- CreateTable
CREATE TABLE "EmployeePIP" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "reviewId" TEXT,
    "reason" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "status" "PIPStatus" NOT NULL DEFAULT 'ACTIVE',
    "improvementNotes" TEXT,
    "isImproved" BOOLEAN,
    "isHrbpApproved" BOOLEAN NOT NULL DEFAULT false,
    "hrbpApprovedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeePIP_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "EmployeePIP" ADD CONSTRAINT "EmployeePIP_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
