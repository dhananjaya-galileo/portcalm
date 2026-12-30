-- AlterTable
ALTER TABLE "EmployeePIP" ADD COLUMN     "goals" TEXT,
ADD COLUMN     "midPointReviewDate" TIMESTAMP(3),
ADD COLUMN     "midPointReviewNotes" TEXT,
ADD COLUMN     "objectives" TEXT,
ADD COLUMN     "performanceGaps" TEXT,
ADD COLUMN     "progressUpdates" JSONB,
ADD COLUMN     "successCriteria" TEXT,
ADD COLUMN     "supportingResources" TEXT;
