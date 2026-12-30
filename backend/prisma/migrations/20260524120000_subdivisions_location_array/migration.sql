-- AlterTable: store multiple locations per sub-division (migrate existing single string values)
ALTER TABLE "SubDivisions" ALTER COLUMN "location" SET DATA TYPE TEXT[] USING ARRAY["location"]::TEXT[];
