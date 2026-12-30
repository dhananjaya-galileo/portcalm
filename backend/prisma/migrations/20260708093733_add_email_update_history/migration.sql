-- CreateTable
CREATE TABLE "EmailUpdateHistory" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityName" TEXT NOT NULL,
    "oldEmail" TEXT NOT NULL,
    "newEmail" TEXT NOT NULL,
    "updatedBy" TEXT,
    "updatedByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailUpdateHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmailUpdateHistory_entityId_idx" ON "EmailUpdateHistory"("entityId");

-- CreateIndex
CREATE INDEX "EmailUpdateHistory_oldEmail_idx" ON "EmailUpdateHistory"("oldEmail");

-- CreateIndex
CREATE INDEX "EmailUpdateHistory_newEmail_idx" ON "EmailUpdateHistory"("newEmail");

-- CreateIndex
CREATE INDEX "EmailUpdateHistory_createdAt_idx" ON "EmailUpdateHistory"("createdAt");
