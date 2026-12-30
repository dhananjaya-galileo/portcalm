-- CreateEnum
CREATE TYPE "UserTag" AS ENUM ('TEST');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tags" "UserTag"[] DEFAULT ARRAY[]::"UserTag"[],
ADD COLUMN     "userGroupId" UUID;

-- CreateTable
CREATE TABLE "UserGroup" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "UserGroup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "User_userGroupId_idx" ON "User"("userGroupId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_userGroupId_fkey" FOREIGN KEY ("userGroupId") REFERENCES "UserGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
