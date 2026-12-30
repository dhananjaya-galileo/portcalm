/*
  Warnings:

  - The values [PENDING_APPROVAL,REJECTED] on the enum `RuleStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `approvedAt` on the `DivisionPayrollRule` table. All the data in the column will be lost.
  - You are about to drop the column `approvedBy` on the `DivisionPayrollRule` table. All the data in the column will be lost.
  - You are about to drop the column `divisionCode` on the `DivisionPayrollRule` table. All the data in the column will be lost.
  - You are about to drop the column `rejectReason` on the `DivisionPayrollRule` table. All the data in the column will be lost.
  - You are about to drop the column `rejectedBy` on the `DivisionPayrollRule` table. All the data in the column will be lost.
  - You are about to drop the column `subdivisionCode` on the `DivisionPayrollRule` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[version]` on the table `DivisionPayrollRule` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "RuleStatus_new" AS ENUM ('ACTIVE', 'SUPERSEDED');
ALTER TABLE "public"."DivisionPayrollRule" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "DivisionPayrollRule" ALTER COLUMN "status" TYPE "RuleStatus_new" USING ("status"::text::"RuleStatus_new");
ALTER TYPE "RuleStatus" RENAME TO "RuleStatus_old";
ALTER TYPE "RuleStatus_new" RENAME TO "RuleStatus";
DROP TYPE "public"."RuleStatus_old";
ALTER TABLE "DivisionPayrollRule" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
COMMIT;

-- DropIndex
DROP INDEX "DivisionPayrollRule_subdivisionCode_status_idx";

-- DropIndex
DROP INDEX "DivisionPayrollRule_subdivisionCode_version_key";

-- AlterTable
ALTER TABLE "DivisionPayrollRule" DROP COLUMN "approvedAt",
DROP COLUMN "approvedBy",
DROP COLUMN "divisionCode",
DROP COLUMN "rejectReason",
DROP COLUMN "rejectedBy",
DROP COLUMN "subdivisionCode",
ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- CreateIndex
-- CREATE UNIQUE INDEX "DivisionPayrollRule_version_key" ON "DivisionPayrollRule"("version");

-- CreateIndex
CREATE INDEX "DivisionPayrollRule_status_idx" ON "DivisionPayrollRule"("status");
