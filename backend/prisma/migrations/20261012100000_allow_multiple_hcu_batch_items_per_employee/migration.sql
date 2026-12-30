-- DropIndex
DROP INDEX "HcuBatchItem_employeeId_key";

-- CreateIndex
CREATE INDEX "HcuBatchItem_employeeId_idx" ON "HcuBatchItem"("employeeId");
