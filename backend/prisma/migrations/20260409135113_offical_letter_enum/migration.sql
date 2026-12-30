-- AlterTable
ALTER TABLE "OfficialLetterRequest" ADD COLUMN     "erApprovedAt" TIMESTAMP(3),
ADD COLUMN     "erApprovedBy" TEXT,
ADD COLUMN     "hrbpApprovedAt" TIMESTAMP(3),
ADD COLUMN     "hrbpApprovedBy" TEXT,
ALTER COLUMN "status" SET DEFAULT 'PENDING_ER_APPROVAL';

-- AlterTable
ALTER TABLE "PayrollAttendance" ALTER COLUMN "updatedAt" DROP DEFAULT;
