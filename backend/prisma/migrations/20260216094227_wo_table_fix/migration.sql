/*
  Warnings:

  - You are about to drop the column `hcuWorkOrderCandidateId` on the `HcuBatchItem` table. All the data in the column will be lost.
  - You are about to drop the column `rvWorkOrderCandidateId` on the `RvBatchItem` table. All the data in the column will be lost.
  - You are about to drop the `HcuWorkOrderCandidate` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `RvWorkOrderCandidate` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[batchId,candidateId]` on the table `HcuBatchItem` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[divisionId]` on the table `HcuWorkOrder` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[batchId,candidateId]` on the table `RvBatchItem` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[divisionId]` on the table `RvWorkOrder` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `divisionId` to the `HcuBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `hcuWorkOrderId` to the `HcuBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `candidateId` to the `HcuBatchItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `divisionId` to the `RvBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `rvWorkOrderId` to the `RvBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `candidateId` to the `RvBatchItem` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "HcuBatchItem" DROP CONSTRAINT "HcuBatchItem_hcuWorkOrderCandidateId_fkey";

-- DropForeignKey
ALTER TABLE "HcuWorkOrderCandidate" DROP CONSTRAINT "HcuWorkOrderCandidate_candidateId_fkey";

-- DropForeignKey
ALTER TABLE "HcuWorkOrderCandidate" DROP CONSTRAINT "HcuWorkOrderCandidate_hcuWorkOrderId_fkey";

-- DropForeignKey
ALTER TABLE "RvBatchItem" DROP CONSTRAINT "RvBatchItem_rvWorkOrderCandidateId_fkey";

-- DropForeignKey
ALTER TABLE "RvWorkOrderCandidate" DROP CONSTRAINT "RvWorkOrderCandidate_candidateId_fkey";

-- DropForeignKey
ALTER TABLE "RvWorkOrderCandidate" DROP CONSTRAINT "RvWorkOrderCandidate_rvWorkOrderId_fkey";

-- DropIndex
DROP INDEX "HcuBatchItem_hcuWorkOrderCandidateId_key";

-- DropIndex
DROP INDEX "HcuWorkOrder_divisionId_date_key";

-- DropIndex
DROP INDEX "RvBatchItem_rvWorkOrderCandidateId_key";

-- DropIndex
DROP INDEX "RvWorkOrder_divisionId_date_key";

-- AlterTable
ALTER TABLE "HcuBatch" ADD COLUMN     "divisionId" UUID NOT NULL,
ADD COLUMN     "hcuWorkOrderId" UUID NOT NULL;

-- AlterTable
ALTER TABLE "HcuBatchItem" DROP COLUMN "hcuWorkOrderCandidateId",
ADD COLUMN     "candidateId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "RvBatch" ADD COLUMN     "divisionId" UUID NOT NULL,
ADD COLUMN     "rvWorkOrderId" UUID NOT NULL;

-- AlterTable
ALTER TABLE "RvBatchItem" DROP COLUMN "rvWorkOrderCandidateId",
ADD COLUMN     "candidateId" TEXT NOT NULL;

-- DropTable
DROP TABLE "HcuWorkOrderCandidate";

-- DropTable
DROP TABLE "RvWorkOrderCandidate";

-- CreateIndex
CREATE UNIQUE INDEX "HcuBatchItem_batchId_candidateId_key" ON "HcuBatchItem"("batchId", "candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "HcuWorkOrder_divisionId_key" ON "HcuWorkOrder"("divisionId");

-- CreateIndex
CREATE UNIQUE INDEX "RvBatchItem_batchId_candidateId_key" ON "RvBatchItem"("batchId", "candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "RvWorkOrder_divisionId_key" ON "RvWorkOrder"("divisionId");

-- AddForeignKey
ALTER TABLE "HcuBatch" ADD CONSTRAINT "HcuBatch_hcuWorkOrderId_fkey" FOREIGN KEY ("hcuWorkOrderId") REFERENCES "HcuWorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuBatch" ADD CONSTRAINT "HcuBatch_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HcuBatchItem" ADD CONSTRAINT "HcuBatchItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatch" ADD CONSTRAINT "RvBatch_rvWorkOrderId_fkey" FOREIGN KEY ("rvWorkOrderId") REFERENCES "RvWorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatch" ADD CONSTRAINT "RvBatch_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatchItem" ADD CONSTRAINT "RvBatchItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
