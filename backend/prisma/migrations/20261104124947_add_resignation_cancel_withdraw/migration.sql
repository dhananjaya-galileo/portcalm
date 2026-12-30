/*
  Warnings:

  - The values [WITHDRAWN] on the enum `ResignationStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "ResignationStatus_new" AS ENUM ('PENDING_DIVISION_ER', 'PENDING_SUPERVISOR_APPROVAL', 'PENDING_DIVISION_HEAD_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED');
ALTER TABLE "public"."EmployeeResignation" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "EmployeeResignation" ALTER COLUMN "status" TYPE "ResignationStatus_new" USING ("status"::text::"ResignationStatus_new");
ALTER TYPE "ResignationStatus" RENAME TO "ResignationStatus_old";
ALTER TYPE "ResignationStatus_new" RENAME TO "ResignationStatus";
DROP TYPE "public"."ResignationStatus_old";
ALTER TABLE "EmployeeResignation" ALTER COLUMN "status" SET DEFAULT 'PENDING_DIVISION_ER';
COMMIT;

-- AlterTable
ALTER TABLE "EmployeeResignation" ADD COLUMN     "cancelWithdrawDecisionAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawDecisionById" UUID,
ADD COLUMN     "cancelWithdrawDecisionComment" TEXT,
ADD COLUMN     "cancelWithdrawReason" TEXT,
ADD COLUMN     "cancelWithdrawRequestedAt" TIMESTAMP(3),
ADD COLUMN     "cancelWithdrawRequestedById" UUID,
ADD COLUMN     "cancelWithdrawStatus" "CancelWithdrawStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "cancelWithdrawType" "CancelWithdrawType";

-- AddForeignKey
ALTER TABLE "EmployeeResignation" ADD CONSTRAINT "EmployeeResignation_cancelWithdrawRequestedById_fkey" FOREIGN KEY ("cancelWithdrawRequestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeResignation" ADD CONSTRAINT "EmployeeResignation_cancelWithdrawDecisionById_fkey" FOREIGN KEY ("cancelWithdrawDecisionById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
