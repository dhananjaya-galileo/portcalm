/*
  Warnings:

  - A unique constraint covering the columns `[version]` on the table `DivisionPayrollRule` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "EmployeeVisaImmigration" ADD COLUMN     "residenceVisaPaymentDate" TIMESTAMP(3);
