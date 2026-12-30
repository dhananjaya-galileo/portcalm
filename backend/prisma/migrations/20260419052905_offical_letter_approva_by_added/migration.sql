-- AlterEnum
ALTER TYPE "OfficialLetterStatus" ADD VALUE 'PENDING_APPROVAL';

-- AlterTable
ALTER TABLE "OfficialLetterRequest" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedBy" TEXT;
