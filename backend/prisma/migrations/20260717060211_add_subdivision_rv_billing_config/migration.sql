-- CreateTable
CREATE TABLE "SubDivisionRvBillingConfig" (
    "id" TEXT NOT NULL,
    "subdivisionCode" TEXT NOT NULL,
    "rvBillingDateField" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "changedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubDivisionRvBillingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubDivisionRvBillingConfig_subdivisionCode_effectiveFrom_idx" ON "SubDivisionRvBillingConfig"("subdivisionCode", "effectiveFrom");
