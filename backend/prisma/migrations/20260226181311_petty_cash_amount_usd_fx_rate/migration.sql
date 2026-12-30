-- AlterTable
ALTER TABLE "PettyCash" ADD COLUMN     "amountUsd" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
ADD COLUMN     "fxRateId" UUID;

-- AddForeignKey
ALTER TABLE "PettyCash" ADD CONSTRAINT "PettyCash_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
