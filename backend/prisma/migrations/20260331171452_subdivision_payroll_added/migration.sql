/*
  Warnings:

  - You are about to drop the `PayrollCycleSchedule` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "PayrollCycleSchedule" DROP CONSTRAINT "PayrollCycleSchedule_subdivisionCode_fkey";

-- AlterTable
ALTER TABLE "SubDivisions" ADD COLUMN     "cycleEndDay" INTEGER,
ADD COLUMN     "cycleStartDay" INTEGER;

-- DropTable
DROP TABLE "PayrollCycleSchedule";
