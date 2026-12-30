-- CreateEnum
CREATE TYPE "PhTreatment" AS ENUM ('PAID', 'UNPAID', 'OT_RATE');

-- AlterTable
ALTER TABLE "PayrollAttendance" ADD COLUMN     "timeIn" TIMESTAMP(3),
ADD COLUMN     "timeOut" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Roster" (
    "id" TEXT NOT NULL,
    "subdivisionCode" TEXT NOT NULL,
    "shiftStartTime" TEXT NOT NULL,
    "shiftEndTime" TEXT NOT NULL,
    "workingDays" INTEGER[],
    "phTreatment" "PhTreatment" NOT NULL DEFAULT 'OT_RATE',
    "brandName" TEXT,
    "logoUrl" TEXT,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Roster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Roster_subdivisionCode_key" ON "Roster"("subdivisionCode");

-- AddForeignKey
ALTER TABLE "Roster" ADD CONSTRAINT "Roster_subdivisionCode_fkey" FOREIGN KEY ("subdivisionCode") REFERENCES "SubDivisions"("lobCode") ON DELETE RESTRICT ON UPDATE CASCADE;
