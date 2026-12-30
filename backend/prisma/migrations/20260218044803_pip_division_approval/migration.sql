/*
  Warnings:

  - You are about to drop the column `hrbpApprovedAt` on the `EmployeePIP` table. All the data in the column will be lost.
  - You are about to drop the column `isHrbpApproved` on the `EmployeePIP` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "EmployeePIP" DROP COLUMN "hrbpApprovedAt",
DROP COLUMN "isHrbpApproved",
ADD COLUMN     "divisionApprovedAt" TIMESTAMP(3),
ADD COLUMN     "divisionComment" TEXT,
ADD COLUMN     "isDivisionApproved" BOOLEAN NOT NULL DEFAULT false;
