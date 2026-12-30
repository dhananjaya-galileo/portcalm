-- CreateEnum
CREATE TYPE "EmployeeEventType" AS ENUM ('RENEWAL', 'RESTAMPING', 'VISA_TRANSFER', 'CONTRACT_UPDATE');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('PENDING', 'IN_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "ApprovalTemplate" (
    "id" UUID NOT NULL,
    "eventType" "EmployeeEventType" NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ApprovalTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalTemplateStep" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "roleId" UUID NOT NULL,
    "canSendBack" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ApprovalTemplateStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeEvent" (
    "id" UUID NOT NULL,
    "employeeId" TEXT NOT NULL,
    "eventType" "EmployeeEventType" NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'PENDING',
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeApproval" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "currentStep" INTEGER NOT NULL,
    "pendingAtId" UUID NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "EmployeeApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeApprovalTransaction" (
    "id" UUID NOT NULL,
    "approvalId" UUID NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actedBy" UUID NOT NULL,
    "comment" TEXT,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeApprovalTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalTemplateStep_templateId_stepOrder_key" ON "ApprovalTemplateStep"("templateId", "stepOrder");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeApproval_eventId_key" ON "EmployeeApproval"("eventId");

-- AddForeignKey
ALTER TABLE "ApprovalTemplateStep" ADD CONSTRAINT "ApprovalTemplateStep_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalTemplateStep" ADD CONSTRAINT "ApprovalTemplateStep_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ApprovalTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeEvent" ADD CONSTRAINT "EmployeeEvent_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeApproval" ADD CONSTRAINT "EmployeeApproval_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "EmployeeEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeApproval" ADD CONSTRAINT "EmployeeApproval_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ApprovalTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeApproval" ADD CONSTRAINT "EmployeeApproval_pendingAtId_fkey" FOREIGN KEY ("pendingAtId") REFERENCES "ApprovalTemplateStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeApprovalTransaction" ADD CONSTRAINT "EmployeeApprovalTransaction_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "EmployeeApproval"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeApprovalTransaction" ADD CONSTRAINT "EmployeeApprovalTransaction_actedBy_fkey" FOREIGN KEY ("actedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
