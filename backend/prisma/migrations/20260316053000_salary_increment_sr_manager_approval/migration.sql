-- AlterTable
ALTER TABLE "ConfirmationChangeLog" ADD COLUMN "approvedBySeniorManagerId" TEXT,
ADD COLUMN "approvedBySeniorManagerAt" TIMESTAMP(3),
ADD COLUMN "signedDocumentFileKey" TEXT;
