-- CreateTable
CREATE TABLE "SubDivisionClientServiceMember" (
    "id" UUID NOT NULL,
    "subDivisionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubDivisionClientServiceMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubDivisionClientServiceMember_userId_idx" ON "SubDivisionClientServiceMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SubDivisionClientServiceMember_subDivisionId_userId_key" ON "SubDivisionClientServiceMember"("subDivisionId", "userId");

-- AddForeignKey
ALTER TABLE "SubDivisionClientServiceMember" ADD CONSTRAINT "SubDivisionClientServiceMember_subDivisionId_fkey" FOREIGN KEY ("subDivisionId") REFERENCES "SubDivisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisionClientServiceMember" ADD CONSTRAINT "SubDivisionClientServiceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
