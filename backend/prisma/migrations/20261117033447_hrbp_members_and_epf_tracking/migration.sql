-- CreateTable
CREATE TABLE "SubDivisionHrbpMember" (
    "id" UUID NOT NULL,
    "subDivisionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubDivisionHrbpMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeEpfTracking" (
    "id" UUID NOT NULL,
    "employeeId" TEXT NOT NULL,
    "isFormSubmitted" BOOLEAN NOT NULL DEFAULT false,
    "formSubmittedAt" TIMESTAMP(3),
    "formSubmittedBy" UUID,
    "isRegistered" BOOLEAN NOT NULL DEFAULT false,
    "registeredAt" TIMESTAMP(3),
    "registeredBy" UUID,
    "isBCardUpdated" BOOLEAN NOT NULL DEFAULT false,
    "bCardUpdatedAt" TIMESTAMP(3),
    "bCardUpdatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeEpfTracking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubDivisionHrbpMember_userId_idx" ON "SubDivisionHrbpMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisionHrbpMember_subDivisionId_userId_key" ON "SubDivisionHrbpMember"("subDivisionId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeEpfTracking_employeeId_key" ON "EmployeeEpfTracking"("employeeId");

-- AddForeignKey
ALTER TABLE "SubDivisionHrbpMember" ADD CONSTRAINT "SubDivisionHrbpMember_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisionHrbpMember" ADD CONSTRAINT "SubDivisionHrbpMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeEpfTracking" ADD CONSTRAINT "EmployeeEpfTracking_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
