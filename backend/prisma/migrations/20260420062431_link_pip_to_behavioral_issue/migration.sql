-- AlterTable
ALTER TABLE "EmployeePIP" ADD COLUMN     "behavioralIssueId" TEXT;

-- AddForeignKey
ALTER TABLE "EmployeePIP" ADD CONSTRAINT "EmployeePIP_behavioralIssueId_fkey" FOREIGN KEY ("behavioralIssueId") REFERENCES "BehavioralIssue"("id") ON DELETE SET NULL ON UPDATE CASCADE;
