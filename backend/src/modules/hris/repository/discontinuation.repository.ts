import { prisma } from "../../../lib/prisma";

const DIVISION_ER_DONE_CONDITION = {
  isAssetsReturned: true,
  isDivFormalitiesDone: true,
  isExitInterviewDone: true,
  OR: [{ isExpat: false }, { returnTravelDate: { not: null } }],
};

export class DiscontinuationRepository {
  private buildDivisionErWhere(search: string | undefined, extra: any, lobCodes?: string[] | null) {
    const employeeWhere: any = { isDeleted: false };
    if (lobCodes) employeeWhere.subdivisionCode = { in: lobCodes };
    if (search) {
      employeeWhere.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
        { employeeNo: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { nicOrPassport: { contains: search, mode: "insensitive" } },
      ];
    }
    return { employee: employeeWhere, ...extra };
  }

  private async findDivisionErRecords(where: any, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      prisma.employeeDiscontinuation.findMany({
        where,
        include: {
          employee: {
            include: {
              designation: { select: { title: true } },
              department: { select: { name: true } },
            },
          },
          resignation: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.employeeDiscontinuation.count({ where }),
    ]);
    return { data, total };
  }

  /** Records still awaiting Division ER checklist completion. */
  async findDivisionErPending(params: { page: number; limit: number; search?: string; lobCodes?: string[] | null }) {
    const where = this.buildDivisionErWhere(params.search, {
      status: "PENDING_CHECKLIST",
      NOT: DIVISION_ER_DONE_CONDITION,
    }, params.lobCodes);
    return this.findDivisionErRecords(where, params.page, params.limit);
  }

  /** Records where Division ER's checklist is done or the discontinuation has moved past it. */
  async findDivisionErHistory(params: { page: number; limit: number; search?: string; lobCodes?: string[] | null }) {
    const where = this.buildDivisionErWhere(params.search, {
      OR: [{ status: { not: "PENDING_CHECKLIST" } }, DIVISION_ER_DONE_CONDITION],
    }, params.lobCodes);
    return this.findDivisionErRecords(where, params.page, params.limit);
  }

  async getReviewWithEmployee(reviewId: string) {
    return prisma.performanceReview.findUnique({
      where: { id: reviewId, employee: { isDeleted: false } },
      include: { employee: true },
    });
  }

  async updateEmployeeInactiveDetails(employeeId: string, lastWorkingDay: Date, reason?: string) {
    return prisma.employee.update({
      where: { id: employeeId },
      data: {
        dateOfInactive: lastWorkingDay,
        reasonForInactive: reason || "Discontinuation",
      }
    });
  }

  async upsertDiscontinuation(data: {
    reviewId: string;
    employeeId: string;
    lastWorkingDay: Date;
    reason?: string;
    isExpat: boolean;
  }) {
    return prisma.employeeDiscontinuation.upsert({
      where: { reviewId: data.reviewId },
      update: {
        lastWorkingDay: data.lastWorkingDay,
        reason: data.reason,
        isExpat: data.isExpat,
      },
      create: {
        reviewId: data.reviewId,
        employeeId: data.employeeId,
        lastWorkingDay: data.lastWorkingDay,
        reason: data.reason,
        isExpat: data.isExpat,
        status: "PENDING_CHECKLIST",
      },
    });
  }

  async updateDiscontinuation(id: string, data: any) {
    return prisma.employeeDiscontinuation.update({
      where: { id },
      data,
      include: { employee: true },
    });
  }

  async findDiscontinuationById(id: string) {
    return prisma.employeeDiscontinuation.findUnique({
      where: { id },
    });
  }

  async findDiscontinuationWithEmployee(id: string) {
    return prisma.employeeDiscontinuation.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            gender: true,
            commencementDate: true,
            permanentAddress: true,
            residentialAddress: true,
            nicOrPassport: true,
            isPassport: true,
            designation: { select: { title: true, level: true } },
            department: { select: { name: true } },
            email: true,
            subdivisionCode: true,
          },
        },
      },
    });
  }


  async findDiscontinuationWithEmployeeMinimal(id: string) {
    return prisma.employeeDiscontinuation.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: { employee: { select: { id: true, fullName: true, email: true, subdivisionCode: true } } }
    });
  }

  async updateEmployeeOffboarding(employeeId: string, lastWorkingDay: Date, reason?: string, status: string = "DISCONTINUED") {
    return prisma.employee.update({
      where: { id: employeeId },
      data: {
        employmentStatus: status as any,
        dateOfInactive: lastWorkingDay,
        reasonForInactive: (reason && reason.trim() !== "") ? reason : "Discontinuation",
        activeCarder: false,
      },
    });
  }

  async updateCentralEmployeeOffboarding(employeeId: string) {
    return prisma.centralEmployee.updateMany({
      where: { employeeId: employeeId },
      data: {
        employeeStatus: "INACTIVE" as any,
        activeCarder: false,
      },
    });
  }

  async deactivateUser(email: string) {
    return prisma.user.updateMany({
      where: { email: email, isActive: true },
      data: { isActive: false }
    });
  }

  async findSubdivisionWithHrbp(subdivisionCode: string) {
    return prisma.subDivisions.findUnique({
      where: { lobCode: subdivisionCode },
      include: { hrbp: { select: { email: true } } },
    });
  }
}
