/*
  Warnings:

  - You are about to drop the column `workOrderId` on the `PettyCash` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[pettyCashId]` on the table `HcuBatch` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[pettyCashId]` on the table `LeBatch` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[pettyCashId]` on the table `RvBatch` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `workOrderType` to the `PettyCash` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "PettyCash_workOrderId_key";

-- AlterTable
ALTER TABLE "HcuBatch" ADD COLUMN     "pettyCashId" TEXT;

-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "pettyCashId" TEXT;

-- AlterTable
ALTER TABLE "PettyCash" DROP COLUMN "workOrderId",
ADD COLUMN     "workOrderType" "WorkOrderType" NOT NULL;

-- AlterTable
ALTER TABLE "RvBatch" ADD COLUMN     "pettyCashId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "HcuBatch_pettyCashId_key" ON "HcuBatch"("pettyCashId");

-- CreateIndex
CREATE UNIQUE INDEX "LeBatch_pettyCashId_key" ON "LeBatch"("pettyCashId");

-- CreateIndex
CREATE UNIQUE INDEX "RvBatch_pettyCashId_key" ON "RvBatch"("pettyCashId");

-- AddForeignKey
ALTER TABLE "HcuBatch" ADD CONSTRAINT "HcuBatch_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatch" ADD CONSTRAINT "LeBatch_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatch" ADD CONSTRAINT "RvBatch_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE SET NULL ON UPDATE CASCADE;
