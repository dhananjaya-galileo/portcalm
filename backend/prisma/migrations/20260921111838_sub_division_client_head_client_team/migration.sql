-- AlterTable
ALTER TABLE "SubDivisions" ADD COLUMN     "clientServiceHeadId" UUID,
ADD COLUMN     "clientServiceTeamId" UUID;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_clientServiceHeadId_fkey" FOREIGN KEY ("clientServiceHeadId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDivisions" ADD CONSTRAINT "SubDivisions_clientServiceTeamId_fkey" FOREIGN KEY ("clientServiceTeamId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
