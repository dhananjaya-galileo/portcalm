-- CreateEnum
CREATE TYPE "ApprovalTransactionAction" AS ENUM ('APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "PettyCashApprovalTransaction" (
    "id" TEXT NOT NULL,
    "pettyCashId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "role" "ApprovalRole" NOT NULL,
    "action" "ApprovalTransactionAction" NOT NULL,
    "actedBy" TEXT NOT NULL,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,

    CONSTRAINT "PettyCashApprovalTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PettyCashApprovalTransaction_pettyCashId_idx" ON "PettyCashApprovalTransaction"("pettyCashId");

-- AddForeignKey
ALTER TABLE "PettyCashApprovalTransaction" ADD CONSTRAINT "PettyCashApprovalTransaction_pettyCashId_fkey" FOREIGN KEY ("pettyCashId") REFERENCES "PettyCash"("id") ON DELETE CASCADE ON UPDATE CASCADE;
