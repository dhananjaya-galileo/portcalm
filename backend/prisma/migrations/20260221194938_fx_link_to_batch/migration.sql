/*
  Warnings:

  - The primary key for the `FxRate` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - Changed the type of `id` on the `FxRate` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "FxRate" DROP CONSTRAINT "FxRate_pkey",
DROP COLUMN "id",
ADD COLUMN     "id" UUID NOT NULL,
ADD CONSTRAINT "FxRate_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "HcuBatch" ADD COLUMN     "appliedFxRate" DECIMAL(12,4),
ADD COLUMN     "fxRateId" UUID;

-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "appliedFxRate" DECIMAL(12,4),
ADD COLUMN     "fxRateId" UUID;

-- AlterTable
ALTER TABLE "RvBatch" ADD COLUMN     "appliedFxRate" DECIMAL(12,4),
ADD COLUMN     "fxRateId" UUID;

-- AddForeignKey
ALTER TABLE "HcuBatch" ADD CONSTRAINT "HcuBatch_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeBatch" ADD CONSTRAINT "LeBatch_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatch" ADD CONSTRAINT "RvBatch_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
