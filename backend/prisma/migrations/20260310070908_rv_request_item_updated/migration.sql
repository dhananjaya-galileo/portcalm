/*
  Warnings:

  - A unique constraint covering the columns `[employeeId]` on the table `RvRequestItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "RvRequestItem" DROP CONSTRAINT "RvRequestItem_candidateId_fkey";

-- AlterTable
ALTER TABLE "RvRequestItem" ADD COLUMN     "employeeId" TEXT,
ALTER COLUMN "candidateId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "RvRequestItem_employeeId_key" ON "RvRequestItem"("employeeId");

-- AddForeignKey
ALTER TABLE "RvRequestItem" ADD CONSTRAINT "RvRequestItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvRequestItem" ADD CONSTRAINT "RvRequestItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
