-- CreateEnum
CREATE TYPE "BehavioralInitiatorRole" AS ENUM ('SUPERVISOR', 'DIVISION_ER', 'DIVISION_HEAD');

-- CreateEnum
CREATE TYPE "BehavioralIssueStatus" AS ENUM ('PENDING_INITIAL_APPROVAL', 'PENDING_EMPLOYEE_ACK', 'PENDING_HRBP_REVIEW', 'UNDER_INVESTIGATION', 'OUTCOME_PENDING', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BehavioralIssueType" AS ENUM ('PERFORMANCE', 'DISCIPLINARY', 'SOP_VIOLATION', 'WORK_QUALITY', 'PUNCTUALITY');

-- CreateEnum
CREATE TYPE "BehavioralOutcomeType" AS ENUM ('FIRST_WARNING', 'PIP', 'SUSPENSION', 'TERMINATION', 'CESSATION');

-- CreateTable
CREATE TABLE "BehavioralIssue" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "initiatorId" TEXT NOT NULL,
    "initiatorRole" "BehavioralInitiatorRole" NOT NULL,
    "issueType" "BehavioralIssueType" NOT NULL,
    "description" TEXT NOT NULL,
    "incidentDate" TIMESTAMP(3) NOT NULL,
    "evidenceKeys" TEXT[],
    "status" "BehavioralIssueStatus" NOT NULL DEFAULT 'PENDING_INITIAL_APPROVAL',
    "divisionHeadId" TEXT,
    "divisionHeadApprovedAt" TIMESTAMP(3),
    "divisionHeadComment" TEXT,
    "supervisorId" TEXT,
    "supervisorActionAt" TIMESTAMP(3),
    "supervisorComment" TEXT,
    "hrbpId" TEXT,
    "hrbpReviewedAt" TIMESTAMP(3),
    "hrbpComment" TEXT,
    "hrbpFeedbackNotes" TEXT,
    "isInvestigated" BOOLEAN NOT NULL DEFAULT false,
    "investigatedAt" TIMESTAMP(3),
    "investigationNotes" TEXT,
    "investigatedBy" TEXT,
    "isEmployeeAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "employeeAcknowledgedAt" TIMESTAMP(3),
    "employeeComment" TEXT,
    "outcomeType" "BehavioralOutcomeType",
    "outcomeIssuedAt" TIMESTAMP(3),
    "documentFileKey" TEXT,
    "signedDocumentFileKey" TEXT,
    "linkedPipId" TEXT,
    "linkedReviewId" TEXT,
    "linkedDiscontinuationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BehavioralIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BehavioralIssue_employeeId_idx" ON "BehavioralIssue"("employeeId");

-- CreateIndex
CREATE INDEX "BehavioralIssue_initiatorId_idx" ON "BehavioralIssue"("initiatorId");

-- CreateIndex
CREATE INDEX "BehavioralIssue_status_idx" ON "BehavioralIssue"("status");

-- AddForeignKey
ALTER TABLE "BehavioralIssue" ADD CONSTRAINT "BehavioralIssue_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BehavioralIssue" ADD CONSTRAINT "BehavioralIssue_initiatorId_fkey" FOREIGN KEY ("initiatorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
