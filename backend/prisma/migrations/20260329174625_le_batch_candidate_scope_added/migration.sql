-- CreateEnum
CREATE TYPE "CandidateScope" AS ENUM ('ALL_NON_POEA', 'POEA_ONLY');


-- AlterTable
ALTER TABLE "LeBatch" ADD COLUMN     "candidateScope" "CandidateScope" DEFAULT 'ALL_NON_POEA',
ADD COLUMN     "jobOrderKey" TEXT,
ADD COLUMN     "visaGuaranteeLetterKey" TEXT;
