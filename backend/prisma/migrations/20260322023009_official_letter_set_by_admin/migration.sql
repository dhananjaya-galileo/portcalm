/*
  Warnings:

  - You are about to drop the column `letterType` on the `OfficialLetterRequest` table. All the data in the column will be lost.
  - Added the required column `letterTypeId` to the `OfficialLetterRequest` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "OfficialLetterRequest" DROP COLUMN "letterType",
ADD COLUMN     "letterTypeId" TEXT NOT NULL;

-- DropEnum
DROP TYPE "OfficialLetterType";

-- CreateTable
CREATE TABLE "OfficialLetterType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficialLetterType_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OfficialLetterType_name_key" ON "OfficialLetterType"("name");

-- CreateIndex
CREATE UNIQUE INDEX "OfficialLetterType_code_key" ON "OfficialLetterType"("code");

-- AddForeignKey
ALTER TABLE "OfficialLetterRequest" ADD CONSTRAINT "OfficialLetterRequest_letterTypeId_fkey" FOREIGN KEY ("letterTypeId") REFERENCES "OfficialLetterType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
