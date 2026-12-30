-- CreateTable
CREATE TABLE "TransferRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fromSubdivisionCode" TEXT NOT NULL,
    "toSubdivisionCode" TEXT NOT NULL,
    "initiatedBy" UUID NOT NULL,
    "currentStepOrder" INTEGER NOT NULL DEFAULT 1,
    "status" "OnboardingStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "newDesignationId" TEXT,
    "newBasicSalary" TEXT,
    "newGrade" TEXT,
    "transferDate" TIMESTAMP(3),
    "transferLetterUrl" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransferApprovalTransaction" (
    "id" TEXT NOT NULL,
    "transferRequestId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actedBy" UUID NOT NULL,
    "comment" TEXT,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransferApprovalTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TransferRequest_employeeId_idx" ON "TransferRequest"("employeeId");

-- CreateIndex
CREATE INDEX "TransferRequest_fromSubdivisionCode_status_idx" ON "TransferRequest"("fromSubdivisionCode", "status");

-- CreateIndex
CREATE INDEX "TransferRequest_toSubdivisionCode_status_idx" ON "TransferRequest"("toSubdivisionCode", "status");

-- CreateIndex
CREATE INDEX "TransferRequest_initiatedBy_idx" ON "TransferRequest"("initiatedBy");

-- CreateIndex
CREATE INDEX "TransferApprovalTransaction_transferRequestId_idx" ON "TransferApprovalTransaction"("transferRequestId");

-- CreateIndex
CREATE INDEX "TransferApprovalTransaction_actedBy_idx" ON "TransferApprovalTransaction"("actedBy");

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferRequest" ADD CONSTRAINT "TransferRequest_initiatedBy_fkey" FOREIGN KEY ("initiatedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferApprovalTransaction" ADD CONSTRAINT "TransferApprovalTransaction_transferRequestId_fkey" FOREIGN KEY ("transferRequestId") REFERENCES "TransferRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferApprovalTransaction" ADD CONSTRAINT "TransferApprovalTransaction_actedBy_fkey" FOREIGN KEY ("actedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
