/*
  Warnings:

  - You are about to drop the column `type` on the `RvRequestBatch` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "RvRequestBatch" DROP COLUMN "type";

-- DropEnum
DROP TYPE "RvType";
