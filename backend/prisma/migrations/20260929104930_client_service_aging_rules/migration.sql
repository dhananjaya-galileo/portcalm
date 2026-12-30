-- CreateTable
CREATE TABLE "ClientServiceAgingRule" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "reportKey" VARCHAR(64) NOT NULL,
    "stageKey" VARCHAR(64) NOT NULL DEFAULT 'ANY',
    "thresholdDays" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastAlertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientServiceAgingRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClientServiceAgingRule_isActive_idx" ON "ClientServiceAgingRule"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ClientServiceAgingRule_userId_reportKey_stageKey_key" ON "ClientServiceAgingRule"("userId", "reportKey", "stageKey");
