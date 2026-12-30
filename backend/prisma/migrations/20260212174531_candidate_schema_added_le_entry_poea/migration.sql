/*
  Warnings:

  - You are about to drop the column `leOrEntryVisaIssued` on the `Candidate` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Candidate" DROP COLUMN "leOrEntryVisaIssued",
ADD COLUMN     "hasPoeaApproval" BOOLEAN DEFAULT false,
ADD COLUMN     "isEntryVisaIssued" BOOLEAN DEFAULT false,
ADD COLUMN     "isLeVisaIssued" BOOLEAN DEFAULT false;
