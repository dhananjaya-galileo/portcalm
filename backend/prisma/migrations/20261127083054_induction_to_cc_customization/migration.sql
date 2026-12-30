-- AlterTable
ALTER TABLE "InductionNotificationTemplate" ADD COLUMN     "ccEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "ccRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "toEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "toRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];
