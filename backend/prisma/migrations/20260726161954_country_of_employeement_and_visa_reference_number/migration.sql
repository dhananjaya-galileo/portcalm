-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "employmentVisaReferences" JSONB;

-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "employmentVisaReferences" JSONB;
