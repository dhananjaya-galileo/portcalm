-- AlterTable
ALTER TABLE "Candidate" ALTER COLUMN "province" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "otherReligion" TEXT,
ALTER COLUMN "province" DROP NOT NULL;
