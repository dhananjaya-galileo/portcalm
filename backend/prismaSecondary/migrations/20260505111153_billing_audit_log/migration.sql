-- CreateTable
CREATE TABLE "BillingAuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "userEmail" TEXT,
    "role" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "billingPeriodId" TEXT,
    "divisionCode" TEXT,
    "billingCategory" TEXT,
    "candidateId" TEXT,
    "employeeId" TEXT,
    "amount" DECIMAL(10,2),
    "before" JSONB,
    "after" JSONB,
    "ipAddress" TEXT,
    "requestPath" TEXT,
    "method" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingAuditLog_entity_entityId_idx" ON "BillingAuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_billingPeriodId_idx" ON "BillingAuditLog"("billingPeriodId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_userId_idx" ON "BillingAuditLog"("userId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_action_idx" ON "BillingAuditLog"("action");

-- CreateIndex
CREATE INDEX "BillingAuditLog_createdAt_idx" ON "BillingAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "BillingAuditLog_candidateId_idx" ON "BillingAuditLog"("candidateId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_employeeId_idx" ON "BillingAuditLog"("employeeId");
