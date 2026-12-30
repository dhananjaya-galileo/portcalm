/*
  Warnings:

  - You are about to drop the column `finalBasicSalary` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalCommencementDate` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalContractEndDate` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalDesignationId` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalJoiningDate` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalOtherFieldKey` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalOtherFieldValue` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `finalOtherNotes` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.
  - You are about to drop the column `isApplied` on the `CandidateOfferLetterChangeRequest` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "CandidateOfferLetterChangeRequest" DROP COLUMN "finalBasicSalary",
DROP COLUMN "finalCommencementDate",
DROP COLUMN "finalContractEndDate",
DROP COLUMN "finalDesignationId",
DROP COLUMN "finalJoiningDate",
DROP COLUMN "finalOtherFieldKey",
DROP COLUMN "finalOtherFieldValue",
DROP COLUMN "finalOtherNotes",
DROP COLUMN "isApplied";
