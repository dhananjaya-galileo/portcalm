-- CreateEnum
CREATE TYPE "PcecRequestPurpose" AS ENUM ('ONBOARDING', 'RENEWAL', 'RESTAMPING');

-- AlterTable
ALTER TABLE "PcecRequestBatch" ADD COLUMN     "purpose" "PcecRequestPurpose" NOT NULL DEFAULT 'ONBOARDING';
