import { prisma } from "../../../lib/prisma";

const SCOPE_SUB_DIVISION_SELECT = {
  id: true,
  lobCode: true,
  lobName: true,
  division: {
    select: { id: true, companyName: true, productCode: true },
  },
} as const;

/** Sub-division lookups behind the HRBP dashboard's assigned / view-only scope. */
export class HrbpReportScopeRepository {
  /**
   * Active sub-divisions assigned to an HRBP or HRBP Head: the primary HRBP
   * (hrbpId), additional HRBP members, or the HRBP Head.
   */
  async getAssignedSubDivisions(userId: string) {
    return prisma.subDivisions.findMany({
      where: {
        isActive: true,
        OR: [
          { hrbpId: userId },
          { hrbpMembers: { some: { userId } } },
          { hrbpHeadId: userId },
        ],
      },
      select: SCOPE_SUB_DIVISION_SELECT,
    });
  }

  /** Every active sub-division (HRBP dashboard reports cover all divisions). */
  async getAllActiveSubDivisions() {
    return prisma.subDivisions.findMany({
      where: { isActive: true, division: { isActive: true } },
      select: SCOPE_SUB_DIVISION_SELECT,
      orderBy: [{ division: { companyName: "asc" } }, { lobName: "asc" }],
    });
  }
}
