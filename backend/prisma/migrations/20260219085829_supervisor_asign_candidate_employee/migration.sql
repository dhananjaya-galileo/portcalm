-- DropForeignKey
ALTER TABLE "SupervisorMapping" DROP CONSTRAINT "SupervisorMapping_subordinateId_fkey";

DELETE FROM "SupervisorMapping" WHERE "subordinateId" NOT IN (SELECT "id" FROM "Employee");

-- AddForeignKey
ALTER TABLE "SupervisorMapping" ADD CONSTRAINT "SupervisorMapping_subordinateId_fkey" FOREIGN KEY ("subordinateId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
