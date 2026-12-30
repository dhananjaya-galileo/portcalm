import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";

/**
 * Data access for the HR Data Analyst Custom Report Builder: saved report
 * configurations (always filtered by owner) and the extra person attributes
 * (department, work location) the builder adds to report rows.
 */
export class CustomReportRepository {
  // ---------- Saved reports (private to their owner) ----------

  async findSavedReports(userId: string) {
    return prisma.savedCustomReport.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });
  }

  async findSavedReport(userId: string, id: string) {
    return prisma.savedCustomReport.findFirst({ where: { id, userId } });
  }

  async findSavedReportByName(userId: string, name: string) {
    return prisma.savedCustomReport.findFirst({
      where: { userId, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
  }

  async createSavedReport(data: {
    userId: string;
    name: string;
    dataset: string;
    config: Prisma.InputJsonValue;
  }) {
    return prisma.savedCustomReport.create({ data });
  }

  async updateSavedReport(
    id: string,
    data: { name: string; dataset: string; config: Prisma.InputJsonValue },
  ) {
    return prisma.savedCustomReport.update({ where: { id }, data });
  }

  async deleteSavedReport(id: string) {
    return prisma.savedCustomReport.delete({ where: { id } });
  }

  // ---------- Person attributes for work-item rows ----------

  async findCandidateAttributes(ids: string[]) {
    if (!ids.length) return [];
    return prisma.candidate.findMany({
      where: { id: { in: ids } },
      select: { id: true, workLocation: true, department: { select: { name: true } } },
    });
  }

  async findEmployeeAttributes(ids: string[]) {
    if (!ids.length) return [];
    return prisma.employee.findMany({
      where: { id: { in: ids } },
      select: { id: true, workLocation: true, department: { select: { name: true } } },
    });
  }

  // ---------- Employees dataset ----------

  async findEmployeesForReport() {
    return prisma.employee.findMany({
      where: { isDeleted: false },
      select: {
        id: true,
        fullName: true,
        employeeNo: true,
        nationality: true,
        gender: true,
        isExpat: true,
        // Only read when isPassport — an NIC is never put on a report.
        isPassport: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
        workLocation: true,
        employmentType: true,
        employmentStatus: true,
        joiningDate: true,
        commencementDate: true,
        contractEndDate: true,
        department: { select: { name: true } },
        designation: { select: { title: true } },
        visaImmigration: {
          where: { relationWithCandidate: "SELF" },
          select: { passportNumber: true },
          take: 1,
        },
      },
      orderBy: { fullName: "asc" },
    });
  }

  async findDivisionNames() {
    return prisma.divisions.findMany({ select: { productCode: true, companyName: true } });
  }

  async findSubDivisionNames() {
    return prisma.subDivisions.findMany({ select: { lobCode: true, lobName: true } });
  }
}
