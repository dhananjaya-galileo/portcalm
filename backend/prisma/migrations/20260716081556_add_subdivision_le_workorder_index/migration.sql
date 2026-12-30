/*
  Warnings:

  - A unique constraint covering the columns `[divisionId,subDivisionId]` on the table `LeWorkOrder` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "LeWorkOrder_divisionId_key";

-- CreateIndex
CREATE UNIQUE INDEX "LeWorkOrder_divisionId_subDivisionId_key" ON "LeWorkOrder"("divisionId", "subDivisionId");
