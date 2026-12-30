/*
  Warnings:

  - You are about to drop the column `approvedAt` on the `PettyCash` table. All the data in the column will be lost.
  - You are about to drop the column `approvedBy` on the `PettyCash` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "ApprovalRole" AS ENUM ('VISA_TEAM', 'SENIOR_MANAGER_HR', 'FINANCE');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "PettyCash" DROP COLUMN "approvedAt",
DROP COLUMN "approvedBy";

-- CreateTable
CREATE TABLE "PettyCashApproval" (
    "id" TEXT NOT NULL,
    "pettyCashId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "role" "ApprovalRole" NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectedBy" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PettyCashApproval_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PettyCashApproval_pettyCashId_idx" ON "PettyCashApproval"("pettyCashId");

-- CreateIndex
CREATE UNIQUE INDEX "PettyCashApproval_pettyCashId_level_key" ON "PettyCashApproval"("pettyCashId", "level");

-- AddForeignKey
ALTER TABLE "PettyCashApproval" ADD CONSTRAINT "PettyCashApproval_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE CASCADE ON UPDATE CASCADE;
