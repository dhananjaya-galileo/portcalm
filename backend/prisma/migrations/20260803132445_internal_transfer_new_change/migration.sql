/*
  Warnings:

  - A unique constraint covering the columns `[letterRequestId]` on the table `TransferRequest` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "TransferStage" AS ENUM ('APPROVAL_CHAIN', 'AWAITING_LETTER', 'AWAITING_MOVE_OUT', 'AWAITING_MOVE_OUT_APPROVAL', 'AWAITING_MOVE_IN', 'AWAITING_ACTIVATION', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TransferMoveOutStatus" AS ENUM ('PENDING_CHECKLIST', 'PENDING_OLD_DIVISION_HEAD_APPROVAL', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TransferMoveInStatus" AS ENUM ('PENDING', 'SUBMITTED', 'ACTIVATED');

-- AlterTable
ALTER TABLE "TransferRequest" ADD COLUMN     "effectiveTransferDate" TIMESTAMP(3),
ADD COLUMN     "letterRequestId" TEXT,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "stage" "TransferStage" NOT NULL DEFAULT 'APPROVAL_CHAIN';

-- CreateTable
CREATE TABLE "TransferMoveOut" (
    "id" TEXT NOT NULL,
    "transferRequestId" TEXT NOT NULL,
    "lastWorkingDate" TIMESTAMP(3),
    "isSalaryAllowancesVerified" BOOLEAN NOT NULL DEFAULT false,
    "isReimbursementsCleared" BOOLEAN NOT NULL DEFAULT false,
    "isAssetsReturned" BOOLEAN NOT NULL DEFAULT false,
    "isPipApplicable" BOOLEAN NOT NULL DEFAULT false,
    "isPipCompleted" BOOLEAN NOT NULL DEFAULT false,
    "isDisciplinaryCasesReviewed" BOOLEAN NOT NULL DEFAULT false,
    "isOutstandingTasksCompleted" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT,
    "status" "TransferMoveOutStatus" NOT NULL DEFAULT 'PENDING_CHECKLIST',
    "submittedBy" UUID,
    "submittedAt" TIMESTAMP(3),
    "approvedBy" UUID,
    "approvedAt" TIMESTAMP(3),
    "approvalComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferMoveOut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransferMoveIn" (
    "id" TEXT NOT NULL,
    "transferRequestId" TEXT NOT NULL,
    "joiningDate" TIMESTAMP(3),
    "designationId" TEXT,
    "reportingManagerUserId" UUID,
    "shiftTime" TEXT,
    "departmentId" TEXT,
    "revisedBasicSalary" TEXT,
    "revisedGrade" TEXT,
    "otherInfo" TEXT,
    "revisedAllowances" JSONB,
    "status" "TransferMoveInStatus" NOT NULL DEFAULT 'PENDING',
    "submittedBy" UUID,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferMoveIn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TransferMoveOut_transferRequestId_key" ON "TransferMoveOut"("transferRequestId");

-- CreateIndex
CREATE INDEX "TransferMoveOut_transferRequestId_idx" ON "TransferMoveOut"("transferRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "TransferMoveIn_transferRequestId_key" ON "TransferMoveIn"("transferRequestId");

-- CreateIndex
CREATE INDEX "TransferMoveIn_transferRequestId_idx" ON "TransferMoveIn"("transferRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "TransferRequest_letterRequestId_key" ON "TransferRequest"("letterRequestId");

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_letterRequestId_fkey" FOREIGN KEY ("letterRequestId") REFERENCES "OfficialLetterRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferMoveOut" ADD CONSTRAINT "TransferMoveOut_transferRequestId_fkey" FOREIGN KEY ("transferRequestId") REFERENCES "TransferRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferMoveIn" ADD CONSTRAINT "TransferMoveIn_transferRequestId_fkey" FOREIGN KEY ("transferRequestId") REFERENCES "TransferRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
