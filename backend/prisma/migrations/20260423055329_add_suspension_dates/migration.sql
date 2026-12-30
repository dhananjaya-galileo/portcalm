/*
  Warnings:

  - A unique constraint covering the columns `[employeeNo]` on the table `Candidate` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "BehavioralIssue" ADD COLUMN     "suspensionEndDate" TIMESTAMP(3),
ADD COLUMN     "suspensionStartDate" TIMESTAMP(3);

-- CreateIndex
-- CREATE UNIQUE INDEX "Candidate_employeeNo_key" ON "Candidate"("employeeNo");
