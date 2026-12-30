-- AlterEnum
ALTER TYPE "OfficialLetterStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "OfficialLetterRequest" ADD COLUMN     "cancelWithdrawDecisionAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawDecisionById" TEXT,
ADD COLUMN     "cancelWithdrawDecisionComment" TEXT,
ADD COLUMN     "cancelWithdrawReason" TEXT,
ADD COLUMN     "cancelWithdrawRequestedAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawRequestedById" TEXT,
ADD COLUMN     "cancelWithdrawRequestedByRole" TEXT,
ADD COLUMN     "cancelWithdrawStatus" "CancelWithdrawStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "cancelWithdrawType" "CancelWithdrawType";

