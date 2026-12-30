/*
  Warnings:

  - A unique constraint covering the columns `[pettyCashRefNo]` on the table `PettyCash` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[trustReceiptNo]` on the table `PettyCashReceipt` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `pettyCashRefNo` to the `PettyCash` table without a default value. This is not possible if the table is not empty.
  - Added the required column `trustReceiptNo` to the `PettyCashReceipt` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "PettyCash" ADD COLUMN     "pettyCashRefNo" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PettyCashReceipt" ADD COLUMN     "trustReceiptNo" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "PettyCash_pettyCashRefNo_key" ON "PettyCash"("pettyCashRefNo");

-- CreateIndex
CREATE UNIQUE INDEX "PettyCashReceipt_trustReceiptNo_key" ON "PettyCashReceipt"("trustReceiptNo");
