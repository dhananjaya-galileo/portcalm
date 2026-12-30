import { prisma } from "../../../lib/prisma";

export class PassportValidityRepository {
  /**
   * Own (SELF) visa records of active expat employees who hold a residence
   * visa and have a passport expiry date not yet passed.
   */
  async findActiveExpatPassports(today: Date) {
    return prisma.employeeVisaImmigration.findMany({
      where: {
        relationWithCandidate: "SELF",
        passportDateExpiry: { gte: today },
        residenceVisaExpiryDate: { not: null },
        employee: { isDeleted: false, activeCarder: true, isExpat: true },
      },
      select: {
        passportNumber: true,
        passportDateExpiry: true,
        residenceVisaValidityPeriod: true,
        residenceVisaIssuedDate: true,
        residenceVisaExpiryDate: true,
        employee: { select: { id: true, fullName: true, subdivisionCode: true } },
      },
    });
  }
}
