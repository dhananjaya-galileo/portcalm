import { prisma } from "../../../lib/prisma";

/** Data access for the shared "may this user act on this employee" check. */
export class HrisAccessRepository {
  /** Sub-division codes where the user is Division Head, Division ER, HRBP or HRBP Head. */
  async findSubdivisionCodesForUser(userId: string): Promise<string[]> {
    const rows = await prisma.subDivisions.findMany({
      where: {
        OR: [
          { divisionHeadId: userId },
          { divisionErId: userId },
          { hrbpId: userId },
          { hrbpHeadId: userId },
        ],
      },
      select: { lobCode: true },
    });
    return rows.map((r) => r.lobCode);
  }

  /** True when the user is mapped as the supervisor of the employee. */
  async isSupervisorOf(userId: string, employeeId: string): Promise<boolean> {
    const mapping = await prisma.supervisorMapping.findFirst({
      where: { supervisorId: userId, subordinateId: employeeId },
      select: { id: true },
    });
    return Boolean(mapping);
  }

  async findEmployeeIdByEmail(email: string): Promise<string | null> {
    const employee = await prisma.employee.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, isDeleted: false },
      select: { id: true },
    });
    return employee?.id ?? null;
  }

  async findEmployeeAccessInfo(employeeId: string) {
    return prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, email: true, subdivisionCode: true, isDeleted: true },
    });
  }
}
