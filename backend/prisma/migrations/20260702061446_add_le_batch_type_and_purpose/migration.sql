-- CreateEnum
CREATE TYPE "LeBatchType" AS ENUM ('CANDIDATE', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "LeBatchPurpose" AS ENUM ('ONBOARDING', 'RESTAMPING', 'LE_REAPPLY');

-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "batchType" "LeBatchType" NOT NULL DEFAULT 'CANDIDATE',
ADD COLUMN     "purpose" "LeBatchPurpose" NOT NULL DEFAULT 'ONBOARDING';
