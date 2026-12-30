-- AlterTable
ALTER TABLE "LeBatchItem" ADD COLUMN     "employeeId" TEXT;

-- CreateIndex
CREATE INDEX "LeBatchItem_employeeId_idx" ON "LeBatchItem"("employeeId");

-- AddForeignKey
ALTER TABLE "LeBatchItem" ADD CONSTRAINT "LeBatchItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
