/*
  Warnings:

  - A unique constraint covering the columns `[month,year,subdivisionCode]` on the table `PayrollCycle` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `subdivisionCode` to the `PayrollCycle` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "PayrollCycle_month_year_key";

-- AlterTable
ALTER TABLE "PayrollCycle" ADD COLUMN     "subdivisionCode" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "PayrollCycle_subdivisionCode_idx" ON "PayrollCycle"("subdivisionCode");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollCycle_month_year_subdivisionCode_key" ON "PayrollCycle"("month", "year", "subdivisionCode");

-- AddForeignKey
ALTER TABLE "PayrollCycle" ADD CONSTRAINT "PayrollCycle_subdivisionCode_fkey" FOREIGN KEY ("subdivisionCode") REFERENCES "SubDivisions"("lobCode") ON DELETE RESTRICT ON UPDATE CASCADE;
