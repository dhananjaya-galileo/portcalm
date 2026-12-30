-- CreateEnum
CREATE TYPE "BalancePeriodStatus" AS ENUM ('NOT_REQUIRED', 'REQUIRED', 'STAMPED');

-- AlterEnum
ALTER TYPE "VisaPenaltyType" ADD VALUE 'BALANCE_PERIOD';

-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "balancePeriodStatus" "BalancePeriodStatus" NOT NULL DEFAULT 'NOT_REQUIRED';

-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "balancePeriodDieSubmissionDate" TIMESTAMP(3),
ADD COLUMN     "balancePeriodPassportSubmissionDate" TIMESTAMP(3),
ADD COLUMN     "balancePeriodStatus" "BalancePeriodStatus" NOT NULL DEFAULT 'NOT_REQUIRED';

-- CreateIndex
CREATE INDEX "EmployeeVisaImmigration_balancePeriodStatus_idx" ON "EmployeeVisaImmigration"("balancePeriodStatus");
