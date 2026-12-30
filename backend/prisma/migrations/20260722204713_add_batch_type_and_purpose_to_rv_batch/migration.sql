-- CreateEnum
CREATE TYPE "RvBatchType" AS ENUM ('EMPLOYEE', 'DEPENDANT');

-- CreateEnum
CREATE TYPE "RvBatchPurpose" AS ENUM ('ONBOARDING', 'RENEWAL');

-- AlterTable
ALTER TABLE "RvBatch" ADD COLUMN     "batchType" "RvBatchType" NOT NULL DEFAULT 'EMPLOYEE',
ADD COLUMN     "purpose" "RvBatchPurpose" NOT NULL DEFAULT 'ONBOARDING';
