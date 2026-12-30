/*
  Warnings:

  - A unique constraint covering the columns `[employeeId]` on the table `DieRequestCandidate` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "DieBatchType" AS ENUM ('CANDIDATE', 'EMPLOYEE');

-- DropForeignKey
ALTER TABLE "DieRequestCandidate" DROP CONSTRAINT "DieRequestCandidate_candidateId_fkey";

-- DropIndex
DROP INDEX "DieRequestCandidate_candidateId_key";

-- AlterTable
ALTER TABLE "DieRequestBatch" ADD COLUMN     "batchType" "DieBatchType" NOT NULL DEFAULT 'CANDIDATE';

-- AlterTable
ALTER TABLE "DieRequestCandidate" ADD COLUMN     "employeeId" TEXT,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "DieRequestCandidate_employeeId_key" ON "DieRequestCandidate"("employeeId");

-- AddForeignKey
ALTER TABLE "DieRequestCandidate" ADD CONSTRAINT "DieRequestCandidate_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DieRequestCandidate" ADD CONSTRAINT "DieRequestCandidate_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
