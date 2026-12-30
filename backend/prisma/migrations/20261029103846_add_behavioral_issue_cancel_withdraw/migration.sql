-- AlterEnum
ALTER TYPE "BehavioralIssueStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "BehavioralIssue" ADD COLUMN     "cancelWithdrawDecisionAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawDecisionById" UUID,
ADD COLUMN     "cancelWithdrawDecisionComment" TEXT,
ADD COLUMN     "cancelWithdrawReason" TEXT,
ADD COLUMN     "cancelWithdrawRequestedAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawRequestedById" UUID,
ADD COLUMN     "cancelWithdrawStatus" "CancelWithdrawStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "cancelWithdrawType" "CancelWithdrawType";

-- AddForeignKey
ALTER TABLE "BehavioralIssue" ADD CONSTRAINT "BehavioralIssue_cancelWithdrawRequestedById_fkey" FOREIGN KEY ("cancelWithdrawRequestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BehavioralIssue" ADD CONSTRAINT "BehavioralIssue_cancelWithdrawDecisionById_fkey" FOREIGN KEY ("cancelWithdrawDecisionById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
