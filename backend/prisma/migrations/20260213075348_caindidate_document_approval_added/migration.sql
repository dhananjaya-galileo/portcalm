-- AlterTable
ALTER TABLE "CandidateDocument" ADD COLUMN     "isApproved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CandidateDocument" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedBy" TEXT;
