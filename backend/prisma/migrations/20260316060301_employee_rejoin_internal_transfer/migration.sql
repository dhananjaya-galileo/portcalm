-- CreateTable
CREATE TABLE "EmployeeRejoin" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeNo" TEXT NOT NULL,
    "rejoinDate" TIMESTAMP(3) NOT NULL,
    "previousInactiveDate" TIMESTAMP(3),
    "previousSubdivisionCode" TEXT,
    "previousDesignationId" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeRejoin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeInternalTransfer" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeNo" TEXT NOT NULL,
    "groupDateOfJoin" TIMESTAMP(3) NOT NULL,
    "fromSubdivisionCode" TEXT,
    "toSubdivisionCode" TEXT,
    "fromDesignationId" TEXT,
    "toDesignationId" TEXT,
    "transferDate" TIMESTAMP(3) NOT NULL,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeInternalTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeRejoin_employeeId_idx" ON "EmployeeRejoin"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeInternalTransfer_employeeId_idx" ON "EmployeeInternalTransfer"("employeeId");

-- AddForeignKey
ALTER TABLE "EmployeeRejoin" ADD CONSTRAINT "EmployeeRejoin_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeInternalTransfer" ADD CONSTRAINT "EmployeeInternalTransfer_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
