-- AlterTable
ALTER TABLE "OfficialLetterType" ADD COLUMN     "allowedRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];
