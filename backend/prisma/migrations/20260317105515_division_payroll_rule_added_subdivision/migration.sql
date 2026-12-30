/*
  Warnings:

  - A unique constraint covering the columns `[subdivisionCode,version]` on the table `DivisionPayrollRule` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `subdivisionCode` to the `DivisionPayrollRule` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "DivisionPayrollRule_divisionCode_status_idx";

-- DropIndex
DROP INDEX "DivisionPayrollRule_divisionCode_version_key";

-- AlterTable
ALTER TABLE "DivisionPayrollRule" ADD COLUMN     "subdivisionCode" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "DivisionPayrollRule_subdivisionCode_status_idx" ON "DivisionPayrollRule"("subdivisionCode", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DivisionPayrollRule_subdivisionCode_version_key" ON "DivisionPayrollRule"("subdivisionCode", "version");
