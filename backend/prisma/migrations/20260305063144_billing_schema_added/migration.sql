-- CreateEnum
CREATE TYPE "BillingCategory" AS ENUM ('LEP', 'RVP', 'ONB', 'HRM');

-- CreateTable
CREATE TABLE "BillingPeriod" (
    "id" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "billingMonth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingTransaction" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "billingPeriodId" TEXT NOT NULL,
    "billingCategory" "BillingCategory" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "createdDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingTransaction_employeeId_idx" ON "BillingTransaction"("employeeId");

-- CreateIndex
CREATE INDEX "BillingTransaction_billingPeriodId_idx" ON "BillingTransaction"("billingPeriodId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingTransaction_employeeId_billingPeriodId_billingCatego_key" ON "BillingTransaction"("employeeId", "billingPeriodId", "billingCategory");

-- AddForeignKey
ALTER TABLE "BillingTransaction" ADD CONSTRAINT "BillingTransaction_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingTransaction" ADD CONSTRAINT "BillingTransaction_billingPeriodId_fkey" FOREIGN KEY ("billingPeriodId") REFERENCES "BillingPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;
