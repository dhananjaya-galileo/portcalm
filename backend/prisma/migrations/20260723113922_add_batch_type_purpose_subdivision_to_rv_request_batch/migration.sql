-- CreateEnum
CREATE TYPE "RvRequestBatchType" AS ENUM ('EMPLOYEE', 'DEPENDANT');

-- CreateEnum
CREATE TYPE "RvRequestBatchPurpose" AS ENUM ('ONBOARDING', 'RENEWAL');

-- AlterTable
ALTER TABLE "RvRequestBatch" ADD COLUMN     "batchType" "RvRequestBatchType" NOT NULL DEFAULT 'EMPLOYEE',
ADD COLUMN     "purpose" "RvRequestBatchPurpose" NOT NULL DEFAULT 'ONBOARDING',
ADD COLUMN     "subdivisionId" UUID;

-- AddForeignKey
ALTER TABLE "RvRequestBatch" ADD CONSTRAINT "RvRequestBatch_subdivisionId_fkey" FOREIGN KEY ("subdivisionId") REFERENCES "SubDivisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
