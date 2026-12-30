-- CreateEnum
CREATE TYPE "AdhocReviewStatus" AS ENUM ('DRAFT', 'PENDING_EMPLOYEE_ACKNOWLEDGEMENT', 'PENDING_DIVISION_APPROVAL', 'CORRECTION_REQUIRED', 'PENDING_EMPLOYEE_FINAL_SIGN_OFF', 'PENDING_DIVISION_FINAL_APPROVAL', 'APPROVED_BY_DIVISION', 'REJECTED');

-- CreateTable
CREATE TABLE "AdhocReview" (
    "id" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "remarks" TEXT,
    "evaluationData" JSONB,
    "reviewPeriod" TEXT NOT NULL,
    "status" "AdhocReviewStatus" NOT NULL DEFAULT 'DRAFT',
    "isPromotionRecommended" BOOLEAN NOT NULL DEFAULT false,
    "isSalaryAdjustmentRecommended" BOOLEAN NOT NULL DEFAULT false,
    "salaryIncrementAmount" DOUBLE PRECISION,
    "recommendedDesignationId" TEXT,
    "effectiveDate" TIMESTAMP(3),
    "isDivisionApproved" BOOLEAN NOT NULL DEFAULT false,
    "divisionApprovedAt" TIMESTAMP(3),
    "divisionComment" TEXT,
    "isDivisionRequestedCorrections" BOOLEAN NOT NULL DEFAULT false,
    "divisionRequestedCorrectionsAt" TIMESTAMP(3),
    "correctionDetails" TEXT,
    "isEmployeeAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "employeeAcknowledgedAt" TIMESTAMP(3),
    "employeeComment" TEXT,
    "isOneOnOneDiscussion" BOOLEAN NOT NULL DEFAULT false,
    "isEmployeeFinalSignOff" BOOLEAN NOT NULL DEFAULT false,
    "employeeFinalSignOffAt" TIMESTAMP(3),
    "employeeFinalComment" TEXT,
    "isDivisionFinalApproved" BOOLEAN NOT NULL DEFAULT false,
    "divisionFinalApprovedAt" TIMESTAMP(3),
    "divisionFinalComment" TEXT,
    "isForwardedToHROps" BOOLEAN NOT NULL DEFAULT false,
    "forwardedToHROpsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdhocReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdhocReview_employeeId_idx" ON "AdhocReview"("employeeId");

-- CreateIndex
CREATE INDEX "AdhocReview_supervisorId_idx" ON "AdhocReview"("supervisorId");

-- CreateIndex
CREATE INDEX "AdhocReview_status_idx" ON "AdhocReview"("status");

-- AddForeignKey
ALTER TABLE "AdhocReview" ADD CONSTRAINT "AdhocReview_recommendedDesignationId_fkey" FOREIGN KEY ("recommendedDesignationId") REFERENCES "Designation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdhocReview" ADD CONSTRAINT "AdhocReview_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdhocReview" ADD CONSTRAINT "AdhocReview_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
