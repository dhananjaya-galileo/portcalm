/*
  Warnings:

  - The `cancelWithdrawDecisionById` column on the `AdhocReview` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - The `cancelWithdrawRequestedById` column on the `AdhocReview` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "AdhocReview" DROP COLUMN "cancelWithdrawDecisionById",
ADD COLUMN     "cancelWithdrawDecisionById" UUID,
DROP COLUMN "cancelWithdrawRequestedById",
ADD COLUMN     "cancelWithdrawRequestedById" UUID;

-- AddForeignKey
ALTER TABLE "AdhocReview" ADD CONSTRAINT "AdhocReview_cancelWithdrawRequestedById_fkey" FOREIGN KEY ("cancelWithdrawRequestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdhocReview" ADD CONSTRAINT "AdhocReview_cancelWithdrawDecisionById_fkey" FOREIGN KEY ("cancelWithdrawDecisionById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
