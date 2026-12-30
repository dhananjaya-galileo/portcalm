-- CreateEnum
CREATE TYPE "DivisionTag" AS ENUM ('TEST');

-- AlterTable
ALTER TABLE "Divisions" ADD COLUMN     "tags" "DivisionTag"[] DEFAULT ARRAY[]::"DivisionTag"[];
