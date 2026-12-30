-- CreateTable
CREATE TABLE "BillingAuditOutbox" (
    "id" TEXT NOT NULL,
    "storage" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingAuditOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingAuditOutbox_createdAt_idx" ON "BillingAuditOutbox"("createdAt");
