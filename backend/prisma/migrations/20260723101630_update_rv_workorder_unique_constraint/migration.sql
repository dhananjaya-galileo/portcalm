/*
  Warnings:

  - A unique constraint covering the columns `[divisionId,subdivisionId]` on the table `RvWorkOrder` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "RvWorkOrder_divisionId_key";

-- CreateIndex
CREATE UNIQUE INDEX "RvWorkOrder_divisionId_subdivisionId_key" ON "RvWorkOrder"("divisionId", "subdivisionId");
