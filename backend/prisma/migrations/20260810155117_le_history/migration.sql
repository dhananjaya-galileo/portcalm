-- CreateTable
CREATE TABLE "EmployeeLeHistory" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leIssueDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeLeHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateLeHistory" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "leIssueDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateLeHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeLeHistory_employeeId_idx" ON "EmployeeLeHistory"("employeeId");

-- CreateIndex
CREATE INDEX "CandidateLeHistory_candidateId_idx" ON "CandidateLeHistory"("candidateId");

-- AddForeignKey
ALTER TABLE "EmployeeLeHistory" ADD CONSTRAINT "EmployeeLeHistory_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateLeHistory" ADD CONSTRAINT "CandidateLeHistory_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
