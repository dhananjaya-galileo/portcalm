/*
  Warnings:

  - You are about to drop the column `type` on the `PcecRequestBatch` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "PcecRequestBatch" DROP COLUMN "type";

-- DropEnum
DROP TYPE "PcecType";
