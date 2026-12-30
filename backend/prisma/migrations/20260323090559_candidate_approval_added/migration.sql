-- CreateEnum
CREATE TYPE "CandidateEventType" AS ENUM ('ONBOARDING', 'DOCUMENT_REVIEW', 'CONTRACT_UPDATE', 'PROFILE_UPDATE');

-- CreateTable
CREATE TABLE "CandidateApprovalTemplate" (
    "id" UUID NOT NULL,
    "eventType" "CandidateEventType" NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CandidateApprovalTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateApprovalTemplateStep" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "roleId" UUID NOT NULL,
    "canSendBack" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CandidateApprovalTemplateStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateEvent" (
    "id" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "eventType" "CandidateEventType" NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'PENDING',
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateApproval" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "currentStep" INTEGER NOT NULL,
    "pendingAtId" UUID NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "CandidateApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateApprovalTransaction" (
    "id" UUID NOT NULL,
    "approvalId" UUID NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actedBy" UUID NOT NULL,
    "comment" TEXT,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateApprovalTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CandidateApprovalTemplateStep_templateId_stepOrder_key" ON "CandidateApprovalTemplateStep"("templateId", "stepOrder");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateApproval_eventId_key" ON "CandidateApproval"("eventId");

-- AddForeignKey
ALTER TABLE "CandidateApprovalTemplateStep" ADD CONSTRAINT "CandidateApprovalTemplateStep_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApprovalTemplateStep" ADD CONSTRAINT "CandidateApprovalTemplateStep_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CandidateApprovalTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateEvent" ADD CONSTRAINT "CandidateEvent_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApproval" ADD CONSTRAINT "CandidateApproval_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CandidateEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApproval" ADD CONSTRAINT "CandidateApproval_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CandidateApprovalTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApproval" ADD CONSTRAINT "CandidateApproval_pendingAtId_fkey" FOREIGN KEY ("pendingAtId") REFERENCES "CandidateApprovalTemplateStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApprovalTransaction" ADD CONSTRAINT "CandidateApprovalTransaction_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "CandidateApproval"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateApprovalTransaction" ADD CONSTRAINT "CandidateApprovalTransaction_actedBy_fkey" FOREIGN KEY ("actedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
