/*
  Warnings:

  - You are about to alter the column `rate` on the `FxRate` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(12,4)`.
  - You are about to drop the column `refId` on the `Ledger` table. All the data in the column will be lost.
  - You are about to drop the column `refType` on the `Ledger` table. All the data in the column will be lost.
  - You are about to alter the column `debit` on the `Ledger` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(14,2)`.
  - You are about to alter the column `credit` on the `Ledger` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(14,2)`.
  - You are about to alter the column `amountLkr` on the `PettyCash` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(14,2)`.
  - You are about to alter the column `totalUsd` on the `WorkOrder` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(12,2)`.
  - You are about to alter the column `totalLkr` on the `WorkOrder` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(14,2)`.
  - You are about to alter the column `amountUsd` on the `WorkOrderItem` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(12,2)`.
  - You are about to alter the column `amountLkr` on the `WorkOrderItem` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(14,2)`.
  - Added the required column `createdBy` to the `Ledger` table without a default value. This is not possible if the table is not empty.
  - Added the required column `lkrAmount` to the `Ledger` table without a default value. This is not possible if the table is not empty.
  - Added the required column `runningBalance` to the `Ledger` table without a default value. This is not possible if the table is not empty.
  - Added the required column `transactionType` to the `Ledger` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "LedgerTransactionType" AS ENUM ('CREDIT_TOPUP', 'DEBIT_ISSUE', 'SETTLEMENT', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "ReceiptType" AS ENUM ('RECEIPT', 'ACKNOWLEDGEMENT', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PettyCashStatus" ADD VALUE 'ISSUED';
ALTER TYPE "PettyCashStatus" ADD VALUE 'OVERDUE';

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "metadata" JSONB;

-- AlterTable
ALTER TABLE "FxRate" ALTER COLUMN "rate" SET DATA TYPE DECIMAL(12,4);

-- AlterTable
ALTER TABLE "Ledger" DROP COLUMN "refId",
DROP COLUMN "refType",
ADD COLUMN     "createdBy" TEXT NOT NULL,
ADD COLUMN     "fxRateId" TEXT,
ADD COLUMN     "lkrAmount" DECIMAL(14,2) NOT NULL,
ADD COLUMN     "pettyCashId" TEXT,
ADD COLUMN     "remarks" TEXT,
ADD COLUMN     "runningBalance" DECIMAL(14,2) NOT NULL,
ADD COLUMN     "transactionType" "LedgerTransactionType" NOT NULL,
ADD COLUMN     "usdAmount" DECIMAL(12,2),
ADD COLUMN     "workOrderId" TEXT,
ALTER COLUMN "debit" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "credit" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "PettyCash" ADD COLUMN     "issuedAt" TIMESTAMP(3),
ADD COLUMN     "issuedBy" TEXT,
ADD COLUMN     "settledAt" TIMESTAMP(3),
ADD COLUMN     "varianceAmount" DECIMAL(14,2),
ALTER COLUMN "amountLkr" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "WorkOrder" ALTER COLUMN "totalUsd" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "totalLkr" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "WorkOrderItem" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "amountUsd" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "amountLkr" SET DATA TYPE DECIMAL(14,2);

-- CreateTable
CREATE TABLE "PettyCashReceipt" (
    "id" TEXT NOT NULL,
    "pettyCashId" TEXT NOT NULL,
    "receiptType" "ReceiptType" NOT NULL,
    "filePath" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,

    CONSTRAINT "PettyCashReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PettyCashReceipt_pettyCashId_idx" ON "PettyCashReceipt"("pettyCashId");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "FxRate_date_idx" ON "FxRate"("date");

-- CreateIndex
CREATE INDEX "Ledger_transactionType_idx" ON "Ledger"("transactionType");

-- CreateIndex
CREATE INDEX "Ledger_workOrderId_idx" ON "Ledger"("workOrderId");

-- CreateIndex
CREATE INDEX "Ledger_pettyCashId_idx" ON "Ledger"("pettyCashId");

-- CreateIndex
CREATE INDEX "Ledger_createdAt_idx" ON "Ledger"("createdAt");

-- CreateIndex
CREATE INDEX "PettyCash_status_idx" ON "PettyCash"("status");

-- CreateIndex
CREATE INDEX "WorkOrder_status_idx" ON "WorkOrder"("status");

-- CreateIndex
CREATE INDEX "WorkOrderItem_workOrderId_idx" ON "WorkOrderItem"("workOrderId");

-- AddForeignKey
ALTER TABLE "PettyCashReceipt" ADD CONSTRAINT "PettyCashReceipt_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ledger" ADD CONSTRAINT "Ledger_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ledger" ADD CONSTRAINT "Ledger_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ledger" ADD CONSTRAINT "Ledger_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
