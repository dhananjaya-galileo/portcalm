-- AlterTable
ALTER TABLE "DivisionPayrollRule" ADD COLUMN     "mercantileMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
ADD COLUMN     "offDayMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
ADD COLUMN     "poyaMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.5;

-- AlterTable
ALTER TABLE "PayrollAttendance" ADD COLUMN     "incentiveAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "mercantileDays" INTEGER,
ADD COLUMN     "offDaysWorked" INTEGER,
ADD COLUMN     "poyaDays" INTEGER,
ADD COLUMN     "variableAllowanceAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;
