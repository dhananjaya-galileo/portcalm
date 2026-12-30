-- AlterTable
ALTER TABLE "ConfirmationChangeLog" ADD COLUMN     "effectiveDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "EmployeeConfirmation" ADD COLUMN     "effectiveDate" TIMESTAMP(3),
ADD COLUMN     "recommendedDesignationId" TEXT;

-- AlterTable
ALTER TABLE "PerformanceReview" ADD COLUMN     "effectiveDate" TIMESTAMP(3),
ADD COLUMN     "isPromotionRecommended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isSalaryAdjustmentRecommended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recommendedDesignationId" TEXT;
