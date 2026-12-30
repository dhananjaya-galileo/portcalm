-- DropIndex
-- DROP INDEX "PerformanceReview_employeeId_reviewPeriod_key";

-- AlterTable
ALTER TABLE "OnboardingForm" ADD COLUMN     "isHrbpRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isRejoin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "linkedEmployeeId" TEXT,
ADD COLUMN     "previousSubdivisionCode" TEXT;

-- CreateIndex
CREATE INDEX "OnboardingForm_isRejoin_status_idx" ON "OnboardingForm"("isRejoin", "status");
