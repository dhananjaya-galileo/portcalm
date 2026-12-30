-- AlterTable
ALTER TABLE "OfficialLetterRequest" ADD COLUMN     "acknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "initiatedBy" TEXT,
ADD COLUMN     "initiatedByRole" TEXT,
ADD COLUMN     "isAcknowledged" BOOLEAN NOT NULL DEFAULT false;
