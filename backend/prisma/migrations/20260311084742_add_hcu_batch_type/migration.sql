-- CreateEnum
CREATE TYPE "HcuBatchType" AS ENUM ('CANDIDATE', 'EMPLOYEE');

-- AlterTable
ALTER TABLE "HcuBatch" ADD COLUMN     "batchType" "HcuBatchType" NOT NULL DEFAULT 'CANDIDATE';
