-- DropIndex
-- DROP INDEX "PerformanceReview_employeeId_reviewPeriod_key";

-- AlterTable
ALTER TABLE "PayrollCycle" ADD COLUMN     "cycleEndDay" INTEGER,
ADD COLUMN     "cycleStartDay" INTEGER;

-- CreateTable
CREATE TABLE "PayrollCycleSchedule" (
    "id" TEXT NOT NULL,
    "subdivisionCode" TEXT NOT NULL,
    "startMonth" INTEGER NOT NULL,
    "startYear" INTEGER NOT NULL,
    "endMonth" INTEGER,
    "endYear" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollCycleSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayrollCycleSchedule_subdivisionCode_key" ON "PayrollCycleSchedule"("subdivisionCode");

-- CreateIndex
CREATE INDEX "PayrollCycleSchedule_isActive_idx" ON "PayrollCycleSchedule"("isActive");

-- AddForeignKey
ALTER TABLE "PayrollCycleSchedule" ADD CONSTRAINT "PayrollCycleSchedule_subdivisionCode_fkey" FOREIGN KEY ("subdivisionCode") REFERENCES "SubDivisions"("lobCode") ON DELETE RESTRICT ON UPDATE CASCADE;
