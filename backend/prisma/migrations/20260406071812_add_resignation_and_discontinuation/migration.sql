-- CreateEnum
CREATE TYPE "DiscontinuationStatus" AS ENUM ('PENDING_CHECKLIST', 'PENDING_GM_SIGN_OFF', 'READY_FOR_FINALIZE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ResignationStatus" AS ENUM ('PENDING_DIVISION_ER', 'PENDING_SUPERVISOR_APPROVAL', 'PENDING_DIVISION_HEAD_APPROVAL', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "VisaBatchStatus" AS ENUM ('PENDING', 'APPROVED', 'COMPLETED');

-- AlterEnum
ALTER TYPE "ContractAction" ADD VALUE 'DISCONTINUE';

-- DropForeignKey
ALTER TABLE "PerformanceReview" DROP CONSTRAINT "PerformanceReview_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "PerformanceReview" DROP CONSTRAINT "PerformanceReview_supervisorId_fkey";

-- AlterTable
ALTER TABLE "EmployeePIP" ADD COLUMN     "isOutcomeAcknowledged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "outcomeAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "outcomeComment" TEXT;

-- CreateTable
CREATE TABLE "EmployeeDiscontinuation" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT,
    "resignationId" TEXT,
    "employeeId" TEXT NOT NULL,
    "lastWorkingDay" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "isAssetsReturned" BOOLEAN NOT NULL DEFAULT false,
    "isFinalSalarySettled" BOOLEAN NOT NULL DEFAULT false,
    "isDivFormalitiesDone" BOOLEAN NOT NULL DEFAULT false,
    "isExitInterviewDone" BOOLEAN NOT NULL DEFAULT false,
    "isEpfEtfClaimed" BOOLEAN NOT NULL DEFAULT false,
    "isExpat" BOOLEAN NOT NULL DEFAULT false,
    "isReturnTicketSubmitted" BOOLEAN NOT NULL DEFAULT false,
    "isPassportHandedOver" BOOLEAN NOT NULL DEFAULT false,
    "isVisaCancellationReqGenerated" BOOLEAN NOT NULL DEFAULT false,
    "isGmApprovedVisaCancellation" BOOLEAN NOT NULL DEFAULT false,
    "isServiceLetterGenerated" BOOLEAN NOT NULL DEFAULT false,
    "serviceLetterFileKey" TEXT,
    "serviceLetterPdfFileKey" TEXT,
    "signedServiceLetterFileKey" TEXT,
    "isGmSignedServiceLetter" BOOLEAN NOT NULL DEFAULT false,
    "gmSignedAt" TIMESTAMP(3),
    "isEmailSent" BOOLEAN NOT NULL DEFAULT false,
    "isSystemAccessRevoked" BOOLEAN NOT NULL DEFAULT false,
    "status" "DiscontinuationStatus" NOT NULL DEFAULT 'PENDING_CHECKLIST',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeDiscontinuation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeResignation" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "proposedLwd" TIMESTAMP(3) NOT NULL,
    "confirmedLwd" TIMESTAMP(3),
    "effectiveDate" TIMESTAMP(3),
    "status" "ResignationStatus" NOT NULL DEFAULT 'PENDING_DIVISION_ER',
    "divisionErReviewerId" TEXT,
    "divisionErReviewedAt" TIMESTAMP(3),
    "supervisorId" TEXT,
    "supervisorApprovedAt" TIMESTAMP(3),
    "supervisorComment" TEXT,
    "divisionHeadId" TEXT,
    "divisionHeadApprovedAt" TIMESTAMP(3),
    "divisionHeadComment" TEXT,
    "resignationFileKey" TEXT,
    "resignationFileName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeResignation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisaCancellationBatch" (
    "id" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "status" "VisaBatchStatus" NOT NULL DEFAULT 'PENDING',
    "documentFileKey" TEXT,
    "documentPdfFileKey" TEXT,
    "signedDocumentFileKey" TEXT,
    "gmApprovedAt" TIMESTAMP(3),
    "gmApprovedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisaCancellationBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisaCancellationBatchEmployee" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "discontinuationId" TEXT NOT NULL,

    CONSTRAINT "VisaCancellationBatchEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDiscontinuation_reviewId_key" ON "EmployeeDiscontinuation"("reviewId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDiscontinuation_resignationId_key" ON "EmployeeDiscontinuation"("resignationId");

-- CreateIndex
CREATE INDEX "EmployeeDiscontinuation_employeeId_idx" ON "EmployeeDiscontinuation"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeDiscontinuation_resignationId_idx" ON "EmployeeDiscontinuation"("resignationId");

-- CreateIndex
CREATE INDEX "EmployeeResignation_employeeId_idx" ON "EmployeeResignation"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeResignation_status_idx" ON "EmployeeResignation"("status");

-- CreateIndex
CREATE UNIQUE INDEX "VisaCancellationBatch_batchNumber_key" ON "VisaCancellationBatch"("batchNumber");

-- CreateIndex
CREATE UNIQUE INDEX "VisaCancellationBatchEmployee_discontinuationId_key" ON "VisaCancellationBatchEmployee"("discontinuationId");

-- CreateIndex
CREATE INDEX "VisaCancellationBatchEmployee_batchId_idx" ON "VisaCancellationBatchEmployee"("batchId");

-- CreateIndex
CREATE INDEX "VisaCancellationBatchEmployee_discontinuationId_idx" ON "VisaCancellationBatchEmployee"("discontinuationId");

-- AddForeignKey
ALTER TABLE "PerformanceReview" ADD CONSTRAINT "PerformanceReview_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceReview" ADD CONSTRAINT "PerformanceReview_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDiscontinuation" ADD CONSTRAINT "EmployeeDiscontinuation_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PerformanceReview"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDiscontinuation" ADD CONSTRAINT "EmployeeDiscontinuation_resignationId_fkey" FOREIGN KEY ("resignationId") REFERENCES "EmployeeResignation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDiscontinuation" ADD CONSTRAINT "EmployeeDiscontinuation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeResignation" ADD CONSTRAINT "EmployeeResignation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisaCancellationBatchEmployee" ADD CONSTRAINT "VisaCancellationBatchEmployee_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "VisaCancellationBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisaCancellationBatchEmployee" ADD CONSTRAINT "VisaCancellationBatchEmployee_discontinuationId_fkey" FOREIGN KEY ("discontinuationId") REFERENCES "EmployeeDiscontinuation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
