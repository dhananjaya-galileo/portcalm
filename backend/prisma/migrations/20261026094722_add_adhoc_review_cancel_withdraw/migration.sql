-- CreateEnum
CREATE TYPE "CancelWithdrawType" AS ENUM ('CANCEL', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "CancelWithdrawStatus" AS ENUM ('NONE', 'PENDING_APPROVAL');

-- AlterEnum
ALTER TYPE "AdhocReviewStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "AdhocReview" ADD COLUMN     "cancelWithdrawDecisionAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawDecisionById" TEXT,
ADD COLUMN     "cancelWithdrawDecisionComment" TEXT,
ADD COLUMN     "cancelWithdrawReason" TEXT,
ADD COLUMN     "cancelWithdrawRequestedAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawRequestedById" TEXT,
ADD COLUMN     "cancelWithdrawStatus" "CancelWithdrawStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "cancelWithdrawType" "CancelWithdrawType";
