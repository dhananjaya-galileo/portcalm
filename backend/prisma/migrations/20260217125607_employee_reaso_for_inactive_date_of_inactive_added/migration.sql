/*
  Warnings:

  - You are about to drop the column `approvedAt` on the `CandidateDocument` table. All the data in the column will be lost.
  - You are about to drop the column `approvedBy` on the `CandidateDocument` table. All the data in the column will be lost.

*/

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "dateOfInactive" TIMESTAMP(3),
ADD COLUMN     "reasonForInactive" TEXT;
