-- CreateEnum
CREATE TYPE "RehireExemptionType" AS ENUM ('TWELVE_MONTH_RESTRICTION', 'BLACKLIST');

-- CreateEnum
CREATE TYPE "RehireExemptionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "blacklistReason" TEXT,
ADD COLUMN     "blacklistedAt" TIMESTAMP(3),
ADD COLUMN     "blacklistedBy" UUID,
ADD COLUMN     "isBlacklisted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OnboardingForm" ADD COLUMN     "divisionHeadStepOrder" INTEGER,
ADD COLUMN     "isPermanentlyRejected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isRehireRestricted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reopenCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "RehireExemptionRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "exemptionType" "RehireExemptionType" NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedBy" UUID NOT NULL,
    "status" "RehireExemptionStatus" NOT NULL DEFAULT 'PENDING',
    "currentStepOrder" INTEGER,
    "consumedAt" TIMESTAMP(3),
    "consumedByFormId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RehireExemptionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RehireExemptionApprovalStep" (
    "id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "allowedRoles" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RehireExemptionApprovalStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RehireExemptionTransaction" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actedBy" UUID NOT NULL,
    "comment" TEXT,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RehireExemptionTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RehireExemptionRequest_employeeId_idx" ON "RehireExemptionRequest"("employeeId");

-- CreateIndex
CREATE INDEX "RehireExemptionRequest_status_idx" ON "RehireExemptionRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "RehireExemptionApprovalStep_order_key" ON "RehireExemptionApprovalStep"("order");

-- CreateIndex
CREATE INDEX "RehireExemptionTransaction_requestId_idx" ON "RehireExemptionTransaction"("requestId");

-- CreateIndex
CREATE INDEX "Employee_isBlacklisted_idx" ON "Employee"("isBlacklisted");

-- CreateIndex
CREATE INDEX "OnboardingForm_isRehireRestricted_status_idx" ON "OnboardingForm"("isRehireRestricted", "status");

-- AddForeignKey
ALTER TABLE "RehireExemptionRequest" ADD CONSTRAINT "RehireExemptionRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RehireExemptionTransaction" ADD CONSTRAINT "RehireExemptionTransaction_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "RehireExemptionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
