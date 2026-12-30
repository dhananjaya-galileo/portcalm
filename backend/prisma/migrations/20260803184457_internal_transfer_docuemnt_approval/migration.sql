/*
  Warnings:

  - The values [AWAITING_LETTER] on the enum `TransferStage` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `letterRequestId` on the `TransferRequest` table. All the data in the column will be lost.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "TransferStage_new" AS ENUM ('APPROVAL_CHAIN', 'AWAITING_LETTER_GENERATION', 'AWAITING_FINAL_APPROVAL', 'AWAITING_MOVE_OUT', 'AWAITING_MOVE_OUT_APPROVAL', 'AWAITING_MOVE_IN', 'AWAITING_ACTIVATION', 'COMPLETED');
ALTER TABLE "public"."TransferRequest" ALTER COLUMN "stage" DROP DEFAULT;
ALTER TABLE "TransferRequest" ALTER COLUMN "stage" TYPE "TransferStage_new" USING ("stage"::text::"TransferStage_new");
ALTER TYPE "TransferStage" RENAME TO "TransferStage_old";
ALTER TYPE "TransferStage_new" RENAME TO "TransferStage";
DROP TYPE "public"."TransferStage_old";
ALTER TABLE "TransferRequest" ALTER COLUMN "stage" SET DEFAULT 'APPROVAL_CHAIN';
COMMIT;

-- DropForeignKey
ALTER TABLE "TransferRequest" DROP CONSTRAINT "TransferRequest_letterRequestId_fkey";

-- DropIndex
DROP INDEX "TransferRequest_letterRequestId_key";

-- AlterTable
ALTER TABLE "TransferRequest" DROP COLUMN "letterRequestId",
ADD COLUMN     "letterApprovedAt" TIMESTAMP(3),
ADD COLUMN     "letterApprovedBy" UUID,
ADD COLUMN     "letterFileKey" TEXT,
ADD COLUMN     "letterGeneratedAt" TIMESTAMP(3),
ADD COLUMN     "letterGeneratedBy" UUID;

-- CreateTable
CREATE TABLE "InternalTransferLetterSettings" (
    "id" TEXT NOT NULL,
    "approverRole" TEXT NOT NULL,
    "updatedBy" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InternalTransferLetterSettings_pkey" PRIMARY KEY ("id")
);
