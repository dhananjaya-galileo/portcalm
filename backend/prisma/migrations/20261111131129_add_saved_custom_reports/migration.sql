-- CreateTable
CREATE TABLE "SavedCustomReport" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "dataset" VARCHAR(32) NOT NULL,
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedCustomReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SavedCustomReport_userId_idx" ON "SavedCustomReport"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedCustomReport_userId_name_key" ON "SavedCustomReport"("userId", "name");
