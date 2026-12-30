/*
  Warnings:

  - The values [SUBMITTED,PENDING_ACK,ACKNOWLEDGED] on the enum `ReviewStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `isSupervisor` on the `Candidate` table. All the data in the column will be lost.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "ReviewStatus_new" AS ENUM ('DRAFT', 'PENDING_DIVISION_APPROVAL', 'APPROVED_BY_DIVISION', 'REJECTED');
ALTER TABLE "public"."PerformanceReview" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "PerformanceReview" ALTER COLUMN "status" TYPE "ReviewStatus_new" USING ("status"::text::"ReviewStatus_new");
ALTER TYPE "ReviewStatus" RENAME TO "ReviewStatus_old";
ALTER TYPE "ReviewStatus_new" RENAME TO "ReviewStatus";
DROP TYPE "public"."ReviewStatus_old";
ALTER TABLE "PerformanceReview" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
COMMIT;

-- AlterTable
ALTER TABLE "Candidate" DROP COLUMN "isSupervisor";

-- AlterTable
ALTER TABLE "Employee" ALTER COLUMN "candidateId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "PerformanceReview" ADD COLUMN     "divisionApprovedAt" TIMESTAMP(3),
ADD COLUMN     "isDivisionApproved" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "EmployeeConfirmation" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "ratingSnapshot" INTEGER NOT NULL,
    "comment" TEXT,
    "isSalaryIncrement" BOOLEAN NOT NULL DEFAULT false,
    "isPromotion" BOOLEAN NOT NULL DEFAULT false,
    "recommendedStatus" "EmploymentStatus" NOT NULL,
    "isDivisionApproved" BOOLEAN NOT NULL DEFAULT false,
    "divisionComment" TEXT,
    "divisionApprovedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeConfirmation_reviewId_key" ON "EmployeeConfirmation"("reviewId");

-- AddForeignKey
ALTER TABLE "EmployeeConfirmation" ADD CONSTRAINT "EmployeeConfirmation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeConfirmation" ADD CONSTRAINT "EmployeeConfirmation_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PerformanceReview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
