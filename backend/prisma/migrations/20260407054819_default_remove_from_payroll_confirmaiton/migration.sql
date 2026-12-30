-- AlterTable
ALTER TABLE "PayrollConfirmation" ALTER COLUMN "confirmedAt" DROP NOT NULL,
ALTER COLUMN "confirmedAt" DROP DEFAULT;
