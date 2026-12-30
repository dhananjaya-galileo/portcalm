/*
  Warnings:

  - A unique constraint covering the columns `[eventType]` on the table `CandidateApprovalTemplate` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "CandidateEventType" ADD VALUE 'LE_REAPPLY';

-- CreateIndex
CREATE UNIQUE INDEX "CandidateApprovalTemplate_eventType_key" ON "CandidateApprovalTemplate"("eventType");
