/*
  Warnings:

  - The values [PCEC_DELAY] on the enum `VisaPenaltyWaiverReason` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "VisaPenaltyWaiverReason_new" AS ENUM ('VISA_TEAM_DELAY');
ALTER TABLE "VisaPenalty" ALTER COLUMN "suggestedWaiverReason" TYPE "VisaPenaltyWaiverReason_new" USING ("suggestedWaiverReason"::text::"VisaPenaltyWaiverReason_new");
ALTER TYPE "VisaPenaltyWaiverReason" RENAME TO "VisaPenaltyWaiverReason_old";
ALTER TYPE "VisaPenaltyWaiverReason_new" RENAME TO "VisaPenaltyWaiverReason";
DROP TYPE "public"."VisaPenaltyWaiverReason_old";
COMMIT;

-- AlterTable
ALTER TABLE "VisaPenalty" ALTER COLUMN "passportDieSubmissionDate" DROP NOT NULL;
