/*
  Warnings:

  - A unique constraint covering the columns `[employeeNo]` on the table `Candidate` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateTable
CREATE TABLE "LeReapplyHistory" (
    "id" TEXT NOT NULL,
    "candidateName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "entryType" "EntryType",
    "prevLeIssueDate" TIMESTAMP(3),
    "reapplyDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "divisionId" TEXT NOT NULL,
    "subdivisionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeReapplyHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeReapplyHistory_divisionId_idx" ON "LeReapplyHistory"("divisionId");

-- CreateIndex
CREATE INDEX "LeReapplyHistory_divisionId_subdivisionId_idx" ON "LeReapplyHistory"("divisionId", "subdivisionId");

-- CreateIndex
CREATE INDEX "LeReapplyHistory_email_idx" ON "LeReapplyHistory"("email");

