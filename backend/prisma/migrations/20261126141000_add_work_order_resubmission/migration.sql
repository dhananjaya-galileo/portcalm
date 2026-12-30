-- CreateEnum: ResubmissionStatus
DO $$ BEGIN
  CREATE TYPE "ResubmissionStatus" AS ENUM (
    'NONE',
    'PENDING_DIV_HEAD',
    'PENDING_VISA_HEAD',
    'REOPENED',
    'PENDING_FINAL_DIV_HEAD',
    'APPROVED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- AlterTable: PcecCoverLetterApproval
ALTER TABLE "PcecCoverLetterApproval"
  ADD COLUMN IF NOT EXISTS "resubmissionStatus" "ResubmissionStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "resubmissionRequestedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "resubmissionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "resubmissionNotes" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PcecCoverLetterApproval_resubmissionStatus_idx" ON "PcecCoverLetterApproval"("resubmissionStatus");

-- CreateEnum: WoResubmissionStatus
DO $$ BEGIN
  CREATE TYPE "WoResubmissionStatus" AS ENUM (
    'PENDING_DIV_HEAD',
    'PENDING_VISA_HEAD',
    'READY_FOR_RESUBMISSION',
    'RESUBMISSION_PENDING_DIV_HEAD',
    'RESUBMISSION_PENDING_VISA_HEAD',
    'RESUBMISSION_APPROVED',
    'PENDING_VISA_HEAD_OVER_60',
    'COMPLETED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable: WorkOrderResubmission
CREATE TABLE IF NOT EXISTS "WorkOrderResubmission" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "candidateId" TEXT NOT NULL,
  "triggerAction" TEXT NOT NULL,
  "initiatedBy" TEXT NOT NULL,
  "initiatedByName" TEXT,
  "initiatedRole" TEXT NOT NULL,
  "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "divHeadApprovedBy" TEXT,
  "divHeadApprovedName" TEXT,
  "divHeadApprovedAt" TIMESTAMP(3),
  "visaHeadApprovedBy" TEXT,
  "visaHeadApprovedName" TEXT,
  "visaHeadApprovedAt" TIMESTAMP(3),
  "status" "WoResubmissionStatus" NOT NULL DEFAULT 'PENDING_DIV_HEAD',
  "isOver60Days" BOOLEAN NOT NULL DEFAULT false,
  "daysElapsed" INTEGER NOT NULL DEFAULT 0,
  "reason" TEXT,
  "notes" TEXT,
  "newCommencementDate" TIMESTAMP(3),
  "oldCoverLetterKey" TEXT,
  "sourceDieBatchId" TEXT,
  "targetDieBatchId" TEXT,
  "leBatchId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WorkOrderResubmission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkOrderResubmission_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WorkOrderResubmission_candidateId_idx" ON "WorkOrderResubmission"("candidateId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WorkOrderResubmission_status_idx" ON "WorkOrderResubmission"("status");
