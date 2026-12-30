/*
  Warnings:

  - You are about to drop the column `leWorkOrderCandidateId` on the `LeBatchItem` table. All the data in the column will be lost.
  - You are about to drop the `LeWorkOrderCandidate` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[batchId,candidateId]` on the table `LeBatchItem` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[divisionId]` on the table `LeWorkOrder` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `divisionId` to the `LeBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `leWorkOrderId` to the `LeBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `candidateId` to the `LeBatchItem` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "LeBatchItem" DROP CONSTRAINT "LeBatchItem_leWorkOrderCandidateId_fkey";

-- DropForeignKey
ALTER TABLE "LeWorkOrderCandidate" DROP CONSTRAINT "LeWorkOrderCandidate_candidateId_fkey";

-- DropForeignKey
ALTER TABLE "LeWorkOrderCandidate" DROP CONSTRAINT "LeWorkOrderCandidate_leWorkOrderId_fkey";

-- DropIndex
DROP INDEX "LeBatchItem_leWorkOrderCandidateId_key";

-- DropIndex
DROP INDEX "LeWorkOrder_divisionId_date_key";

-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "divisionId" UUID NOT NULL,
ADD COLUMN     "leWorkOrderId" UUID NOT NULL;

-- AlterTable
ALTER TABLE "LeBatchItem" DROP COLUMN "leWorkOrderCandidateId",
ADD COLUMN     "candidateId" TEXT NOT NULL;

-- DropTable
DROP TABLE "LeWorkOrderCandidate";

-- CreateIndex
CREATE UNIQUE INDEX "LeBatchItem_batchId_candidateId_key" ON "LeBatchItem"("batchId", "candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "LeWorkOrder_divisionId_key" ON "LeWorkOrder"("divisionId");

-- AddForeignKey
ALTER TABLE "LeBatch" ADD CONSTRAINT "LeBatch_leWorkOrderId_fkey" FOREIGN KEY ("leWorkOrderId") REFERENCES "LeWorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatch" ADD CONSTRAINT "LeBatch_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatchItem" ADD CONSTRAINT "LeBatchItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
