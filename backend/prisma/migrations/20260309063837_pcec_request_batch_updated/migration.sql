/*
  Warnings:

  - A unique constraint covering the columns `[employeeId]` on the table `PcecRequestItem` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PcecBatchType" AS ENUM ('CANDIDATE', 'EMPLOYEE');

-- AlterTable
ALTER TABLE "PcecRequestBatch" ADD COLUMN     "batchType" "PcecBatchType" NOT NULL DEFAULT 'CANDIDATE';

-- AlterTable
ALTER TABLE "PcecRequestItem" ADD COLUMN     "employeeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "PcecRequestItem_employeeId_key" ON "PcecRequestItem"("employeeId");

-- AddForeignKey
ALTER TABLE "PcecRequestItem" ADD CONSTRAINT "PcecRequestItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
