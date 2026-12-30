-- CreateEnum
CREATE TYPE "ApplicantType" AS ENUM ('MAIN_APPLICANT', 'DEPENDANT');

-- AlterTable
ALTER TABLE "OnboardingForm" ADD COLUMN     "applicantType" "ApplicantType" NOT NULL DEFAULT 'MAIN_APPLICANT';
