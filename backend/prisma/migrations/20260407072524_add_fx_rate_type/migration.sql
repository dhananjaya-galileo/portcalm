/*
  Warnings:

  - A unique constraint covering the columns `[date,type]` on the table `FxRate` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "FxRateType" AS ENUM ('GENERAL', 'HCU');

-- DropIndex
DROP INDEX "FxRate_date_key";

-- AlterTable
ALTER TABLE "FxRate" ADD COLUMN     "type" "FxRateType" NOT NULL DEFAULT 'GENERAL';

-- CreateIndex
CREATE UNIQUE INDEX "FxRate_date_type_key" ON "FxRate"("date", "type");
