-- CreateEnum
CREATE TYPE "CancelOrWithdrawType" AS ENUM ('CANCEL', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "CancelOrWithdrawRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "CandidateCancelOrWithdrawRequest" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "type" "CancelOrWithdrawType" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "CancelOrWithdrawRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedBy" UUID NOT NULL,
    "decidedBy" UUID,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "CandidateCancelOrWithdrawRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CandidateCancelOrWithdrawRequest_formId_status_idx" ON "CandidateCancelOrWithdrawRequest"("formId", "status");

-- AddForeignKey
ALTER TABLE "CandidateCancelOrWithdrawRequest" ADD CONSTRAINT "CandidateCancelOrWithdrawRequest_formId_fkey" FOREIGN KEY ("formId") REFERENCES "OnboardingForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateCancelOrWithdrawRequest" ADD CONSTRAINT "CandidateCancelOrWithdrawRequest_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateCancelOrWithdrawRequest" ADD CONSTRAINT "CandidateCancelOrWithdrawRequest_decidedBy_fkey" FOREIGN KEY ("decidedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
