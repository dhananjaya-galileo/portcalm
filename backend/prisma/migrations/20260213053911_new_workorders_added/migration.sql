-- CreateEnum
CREATE TYPE "RvType" AS ENUM ('RV', 'RV_DEPENDANT');

-- CreateTable
CREATE TABLE "RvRequestBatch" (
    "id" UUID NOT NULL,
    "rvBatchId" UUID NOT NULL,
    "type" "RvType" NOT NULL,
    "requestNo" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "isApproved" BOOLEAN NOT NULL DEFAULT false,
    "documentKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RvRequestBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RvRequestItem" (
    "id" UUID NOT NULL,
    "rvRequestBatchId" UUID NOT NULL,
    "rvBatchItemId" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RvRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RvWorkOrder" (
    "id" UUID NOT NULL,
    "divisionId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "currencyCode" VARCHAR(10) NOT NULL DEFAULT 'USD',
    "description" TEXT,
    "status" "LEWorkOrderStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RvWorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RvWorkOrderCandidate" (
    "id" UUID NOT NULL,
    "rvWorkOrderId" UUID NOT NULL,
    "candidateId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 75,
    "glCode" TEXT NOT NULL DEFAULT '5250610027044',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RvWorkOrderCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RvBatch" (
    "id" UUID NOT NULL,
    "batchNo" TEXT NOT NULL,
    "batchDate" TIMESTAMP(3) NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "BatchStatus" NOT NULL DEFAULT 'OPEN',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RvBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RvBatchItem" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "rvWorkOrderCandidateId" UUID NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "glCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RvBatchItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RvRequestBatch_requestNo_key" ON "RvRequestBatch"("requestNo");

-- CreateIndex
CREATE UNIQUE INDEX "RvRequestItem_rvBatchItemId_key" ON "RvRequestItem"("rvBatchItemId");

-- CreateIndex
CREATE UNIQUE INDEX "RvWorkOrder_divisionId_date_key" ON "RvWorkOrder"("divisionId", "date");

-- CreateIndex
CREATE INDEX "RvWorkOrderCandidate_rvWorkOrderId_idx" ON "RvWorkOrderCandidate"("rvWorkOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "RvBatch_batchNo_key" ON "RvBatch"("batchNo");

-- CreateIndex
CREATE INDEX "RvBatchItem_batchId_idx" ON "RvBatchItem"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "RvBatchItem_rvWorkOrderCandidateId_key" ON "RvBatchItem"("rvWorkOrderCandidateId");

-- AddForeignKey
ALTER TABLE "RvRequestBatch" ADD CONSTRAINT "RvRequestBatch_rvBatchId_fkey" FOREIGN KEY ("rvBatchId") REFERENCES "RvBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvRequestItem" ADD CONSTRAINT "RvRequestItem_rvRequestBatchId_fkey" FOREIGN KEY ("rvRequestBatchId") REFERENCES "RvRequestBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvRequestItem" ADD CONSTRAINT "RvRequestItem_rvBatchItemId_fkey" FOREIGN KEY ("rvBatchItemId") REFERENCES "RvBatchItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvRequestItem" ADD CONSTRAINT "RvRequestItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvWorkOrderCandidate" ADD CONSTRAINT "RvWorkOrderCandidate_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvWorkOrderCandidate" ADD CONSTRAINT "RvWorkOrderCandidate_rvWorkOrderId_fkey" FOREIGN KEY ("rvWorkOrderId") REFERENCES "RvWorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatchItem" ADD CONSTRAINT "RvBatchItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "RvBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RvBatchItem" ADD CONSTRAINT "RvBatchItem_rvWorkOrderCandidateId_fkey" FOREIGN KEY ("rvWorkOrderCandidateId") REFERENCES "RvWorkOrderCandidate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
