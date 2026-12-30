-- CreateTable
CREATE TABLE "DocumentSignatoryRule" (
    "id" TEXT NOT NULL,
    "documentName" TEXT NOT NULL,
    "fromSalary" DECIMAL(12,2) NOT NULL,
    "toSalary" DECIMAL(12,2),
    "currencyType" TEXT NOT NULL DEFAULT 'USD',
    "signatory" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentSignatoryRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DocumentSignatoryRule_documentName_idx" ON "DocumentSignatoryRule"("documentName");
