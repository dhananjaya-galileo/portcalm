-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "embassyId" TEXT;

-- AlterTable
ALTER TABLE "CandidateVisaImmigration" ADD COLUMN     "embassyId" TEXT;

-- CreateTable
CREATE TABLE "Embassy" (
    "id" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "addressLine1" TEXT NOT NULL,
    "addressLine2" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Embassy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Embassy_country_isActive_idx" ON "Embassy"("country", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Embassy_country_name_key" ON "Embassy"("country", "name");

-- AddForeignKey
ALTER TABLE "EmployeeVisaImmigration" ADD CONSTRAINT "EmployeeVisaImmigration_embassyId_fkey" FOREIGN KEY ("embassyId") REFERENCES "Embassy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateVisaImmigration" ADD CONSTRAINT "CandidateVisaImmigration_embassyId_fkey" FOREIGN KEY ("embassyId") REFERENCES "Embassy"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Seed the five embassies that were hard-coded in embassy.data.ts, so existing
-- applications keep printing the same address in the DIE Request Letter (PP-1373).
INSERT INTO "Embassy" ("id", "country", "name", "addressLine1", "addressLine2", "isActive", "updatedAt") VALUES
  (gen_random_uuid()::text, 'Nepal', 'Embassy of Sri Lanka in Nepal (Kathmandu)', 'Embassy of Sri Lanka in Nepal (Kathmandu)', NULL, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Pakistan', 'Embassy of Sri Lanka in Pakistan (Islamabad)', 'House No. 62, Ataturk Avenue', 'G-6/3, Islamabad, Pakistan', true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Bangladesh', 'Embassy of Sri Lanka in Bangladesh (Dhaka)', 'House No. 10, Road No. 62. Gulshan -2', 'Dhaka 1212, Bangladesh', true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Turkey', 'Embassy of the Republic of Turkey', 'Embassy of the Republic of Turkey', '50-N, Nyaya Marg, Chanakyapuri', true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'Philippines', 'Embassy of Sri Lanka in the Philippines', 'Embassy of Sri Lanka in the Philippines', 'Unit 1601, 16th Floor, The World Center, 330 Sen. Gil Puyat Avenue, Makati City, Philippines', true, CURRENT_TIMESTAMP);
