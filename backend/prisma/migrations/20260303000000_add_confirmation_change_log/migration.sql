-- CreateTable
CREATE TABLE "ConfirmationChangeLog" (
    "id" TEXT NOT NULL,
    "confirmationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "previousSalary" TEXT NOT NULL,
    "newSalary" TEXT NOT NULL,
    "salaryIncrementAmount" DOUBLE PRECISION,
    "previousLevel" TEXT,
    "previousDesignationTitle" TEXT,
    "newLevel" TEXT,
    "newDesignationTitle" TEXT,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfirmationChangeLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConfirmationChangeLog_confirmationId_idx" ON "ConfirmationChangeLog"("confirmationId");

-- CreateIndex
CREATE INDEX "ConfirmationChangeLog_employeeId_idx" ON "ConfirmationChangeLog"("employeeId");

-- CreateIndex
CREATE INDEX "ConfirmationChangeLog_appliedAt_idx" ON "ConfirmationChangeLog"("appliedAt");

-- AddForeignKey
ALTER TABLE "ConfirmationChangeLog" ADD CONSTRAINT "ConfirmationChangeLog_confirmationId_fkey" FOREIGN KEY ("confirmationId") REFERENCES "EmployeeConfirmation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfirmationChangeLog" ADD CONSTRAINT "ConfirmationChangeLog_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
