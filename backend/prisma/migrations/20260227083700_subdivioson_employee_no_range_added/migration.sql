/*
  Warnings:

  - A unique constraint covering the columns `[employeeNoStart]` on the table `SubDivisions` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[employeeNoEnd]` on the table `SubDivisions` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "SubDivisions" ADD COLUMN     "employeeNoEnd" INTEGER,
ADD COLUMN     "employeeNoStart" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisions_employeeNoStart_key" ON "SubDivisions"("employeeNoStart");

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisions_employeeNoEnd_key" ON "SubDivisions"("employeeNoEnd");
