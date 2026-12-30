/*
  Warnings:

  - You are about to drop the column `visaGuaranteeLetterKey` on the `LeBatch` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "isJobOrderSigned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isVisaGuaranteeSigned" BOOLEAN NOT NULL DEFAULT false;
