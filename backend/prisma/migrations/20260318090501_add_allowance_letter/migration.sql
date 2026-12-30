-- CreateTable
CREATE TABLE "ContractAllowanceLetter" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "allowanceType" TEXT NOT NULL,
    "allowanceAmount" DOUBLE PRECISION NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "documentFileKey" TEXT,
    "signedDocumentFileKey" TEXT,
    "isApprovedByGm" BOOLEAN NOT NULL DEFAULT false,
    "approvedByGmAt" TIMESTAMP(3),
    "approvedByGmId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractAllowanceLetter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContractAllowanceLetter_reviewId_key" ON "ContractAllowanceLetter"("reviewId");

-- AddForeignKey
ALTER TABLE "ContractAllowanceLetter" ADD CONSTRAINT "ContractAllowanceLetter_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PerformanceReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractAllowanceLetter" ADD CONSTRAINT "ContractAllowanceLetter_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
