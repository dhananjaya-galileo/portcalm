-- AlterTable
ALTER TABLE "DieRequestBatch" ADD COLUMN     "documentKeys" TEXT[] DEFAULT ARRAY[]::TEXT[];
