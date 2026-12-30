-- CreateTable
CREATE TABLE "EmployeeHealthCheckHistory" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "visaImmigrationId" TEXT,
    "reportDocumentId" TEXT,
    "healthCheckAppointment" TIMESTAMP(3),
    "healthCheckAppointmentTime" TEXT,
    "healthCheckPassedDate" TIMESTAMP(3),
    "healthCheckResultStatus" "HealthCheckStatus",
    "completedDate" TIMESTAMP(3) NOT NULL,
    "isInitial" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeHealthCheckHistory_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "EmployeeHealthCheckHistory" ADD CONSTRAINT "EmployeeHealthCheckHistory_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHealthCheckHistory" ADD CONSTRAINT "EmployeeHealthCheckHistory_visaImmigrationId_fkey" FOREIGN KEY ("visaImmigrationId") REFERENCES "EmployeeVisaImmigration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHealthCheckHistory" ADD CONSTRAINT "EmployeeHealthCheckHistory_reportDocumentId_fkey" FOREIGN KEY ("reportDocumentId") REFERENCES "EmployeeDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
