import { ReviewStatus, PIPStatus } from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

export class PerformanceRepository {
  private readonly cancelWithdrawInclude = {
    employee: {
      select: { id: true, fullName: true, email: true, divisionCode: true, subdivisionCode: true },
    },
    supervisor: {
      select: { id: true, fullName: true, email: true },
    },
    cancelWithdrawRequestedBy: {
      select: { id: true, name: true, email: true, role: true },
    },
    cancelWithdrawDecisionBy: {
      select: { id: true, name: true, email: true, role: true },
    },
  };

  async create(data: any) {
    return prisma.performanceReview.create({
      data,
    });
  }

  async findById(id: string) {
    return prisma.performanceReview.findUnique({
      where: { id },
      include: this.cancelWithdrawInclude,
    });
  }

  /** Pending + decided cancel/withdraw requests in one paginated list, scoped to the acting Division Head's subdivisions */
  async findCancelWithdrawalsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    lobCodes?: string[] | null;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const employeeWhere: any = {
      isDeleted: false,
      ...(params.lobCodes ? { subdivisionCode: { in: params.lobCodes } } : {}),
    };
    if (params.search) {
      employeeWhere.OR = [
        { fullName: { contains: params.search, mode: "insensitive" } },
        { employeeNo: { contains: params.search, mode: "insensitive" } },
        { email: { contains: params.search, mode: "insensitive" } },
      ];
    }

    const where = {
      employee: employeeWhere,
      OR: [
        { cancelWithdrawStatus: "PENDING_APPROVAL" as const },
        { status: "CANCELLED" as const },
      ],
    };

    const [data, total, pendingCount] = await Promise.all([
      prisma.performanceReview.findMany({
        where,
        include: this.cancelWithdrawInclude,
        orderBy: { updatedAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.performanceReview.count({ where }),
      prisma.performanceReview.count({ where: { employee: employeeWhere, cancelWithdrawStatus: "PENDING_APPROVAL" } }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit), pendingCount };
  }

  async findReviewDetail(id: string) {
    return prisma.performanceReview.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            email: true,
            commencementDate: true,
            currencyType: true,
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
        supervisor: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            email: true,
            designationId: true,
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });
  }

  async updateStatus(id: string, status: ReviewStatus, extra?: Record<string, any>) {
    return prisma.performanceReview.update({
      where: { id },
      data: { status, ...extra },
      include: this.cancelWithdrawInclude,
    });
  }

  async findByUser(userId: string) {
    return prisma.performanceReview.findMany({
      where: {
        OR: [{ supervisorId: userId }, { employeeId: userId }],
        employee: { isDeleted: false },
      },
      orderBy: { createdAt: "desc" },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });
  }

  async approveByDivision(id: string, comment?: string) {
    return prisma.performanceReview.update({
      where: { id },
      data: {
        isDivisionApproved: true,
        divisionApprovedAt: new Date(),
        divisionComment: comment,
        status: "APPROVED_BY_DIVISION",
      },
      include: {
        employee: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });
  }

  async acknowledge(id: string, comment?: string, isOneOnOneDiscussion?: boolean) {
    return prisma.performanceReview.update({
      where: { id },
      data: {
        isEmployeeAcknowledged: true,
        employeeAcknowledgedAt: new Date(),
        employeeComment: comment,
        isOneOnOneDiscussion,
        status: "PENDING_DIVISION_APPROVAL",
      },
    });
  }

  async requestCorrection(id: string, comment?: string) {
    return prisma.performanceReview.update({
      where: { id },
      data: {
        isDivisionRequestedCorrections: true,
        divisionRequestedCorrectionsAt: new Date(),
        divisionComment: comment,
        status: "CORRECTION_REQUIRED",
        isEmployeeAcknowledged: false,
      },
    });
  }

  async resubmit(id: string, data: any) {
    return prisma.performanceReview.update({
      where: { id },
      data: {
        ...data,
        isDivisionRequestedCorrections: false,
        status: "PENDING_EMPLOYEE_ACKNOWLEDGEMENT",
        isEmployeeAcknowledged: false,
        isDivisionApproved: false,
      },
    });
  }

  async getAccessibleSubdivisions(userId: string, role: string): Promise<string[] | null> {
    const restrictedRoles = ["DIVISION_HEAD", "DIVISION_ER", "HRBP", "HRBP_HEAD"];
    if (!restrictedRoles.includes(role)) return null;

    const subDivs = await prisma.subDivisions.findMany({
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
    return subDivs.map((s) => s.lobCode);
  }

  async getApproved(userId?: string, role?: string) {
    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;
    const where: any = { status: "APPROVED_BY_DIVISION" };
    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes }, isDeleted: false };
    }

    return prisma.performanceReview.findMany({
      where,
      orderBy: { divisionApprovedAt: "desc" },
      include: {
        employee: {
          include: {
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
        supervisor: {
          include: {
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });
  }

  async getApprovedPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    rating?: number;
    reviewPeriod?: string;
    userId?: string;
    role?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const lobCodes = params.userId && params.role ? await this.getAccessibleSubdivisions(params.userId, params.role) : null;

    const where: any = { status: "APPROVED_BY_DIVISION" };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes }, isDeleted: false };
    }

    if (params.search) {
      where.employee = {
        ...where.employee,
        OR: [
          { fullName: { contains: params.search, mode: "insensitive" } },
          { employeeId: { contains: params.search, mode: "insensitive" } },
          { email: { contains: params.search, mode: "insensitive" } },
          { nicOrPassport: { contains: params.search, mode: "insensitive" } },
        ],
      };
    }
    if (params.rating) where.rating = params.rating;
    if (params.reviewPeriod) where.reviewPeriod = { contains: params.reviewPeriod, mode: "insensitive" };

    const [data, total] = await Promise.all([
      prisma.performanceReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { divisionApprovedAt: "desc" },
        include: {
          employee: {
            include: {
              designation: { select: { title: true } },
              department: { select: { name: true } },
            },
          },
          supervisor: {
            include: {
              designation: { select: { title: true } },
              department: { select: { name: true } },
            },
          },
        },
      }),
      prisma.performanceReview.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async upsertContractRenewal(reviewId: string, data: any) {
    return prisma.employeeContractRenewal.upsert({
      where: { reviewId },
      update: data,
      create: { reviewId, ...data },
    });
  }

  async findEmployeeMinimal(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      select: { fullName: true, isExpat: true, divisionCode: true, email: true },
    });
  }

  async findUserByEmailMinimal(email: string) {
    return prisma.user.findFirst({
      where: { email },
      select: { id: true },
    });
  }

  async findLinkedPip(reviewId: string) {
    return prisma.employeePIP.findFirst({
      where: { reviewId, status: { in: [PIPStatus.ACTIVE, PIPStatus.EXTENDED] } }
    });
  }

  async updatePipStatus(id: string, data: any) {
    return prisma.employeePIP.update({
      where: { id },
      data,
    });
  }

  async findSubordinateIds(supervisorId: string) {
    const mappings = await prisma.supervisorMapping.findMany({
      where: { supervisorId },
      select: { subordinateId: true },
    });
    return mappings.map(m => m.subordinateId);
  }

  async getEmployeeStats(employeeId: string, supervisorEmpId: string, subordinateIds: string[]) {
    const [pendingConfirmationsData, pendingPips, pendingResignations, pendingUnauthorizedAbsence] = await Promise.all([
      prisma.employeeConfirmation.findMany({
        where: {
          employeeId: employeeId,
          isEmployeeAcknowledged: false,
        },
        select: { id: true, reviewId: true },
      }),
      prisma.employeePIP.count({
        where: {
          employeeId: employeeId,
          isEmployeeAcknowledged: false,
        },
      }),
      prisma.employeeResignation.count({
        where: {
          status: "PENDING_SUPERVISOR_APPROVAL",
          OR: [
            { employeeId: { in: subordinateIds } },
            { supervisorId: supervisorEmpId }
          ]
        },
      }),
      prisma.unauthorizedAbsenceCase.count({
        where: {
          employeeId: employeeId,
          NOT: {
            status: { in: ["CLOSED_RETURNED_TO_WORK", "CLOSED_TERMINATED", "CLOSED_REJECTED"] },
          },
        },
      }),
    ]);

    const confReviewIds = pendingConfirmationsData.map(c => c.reviewId).filter(Boolean) as string[];

    const pendingReviews = await prisma.performanceReview.count({
      where: {
        employeeId: employeeId,
        status: "PENDING_EMPLOYEE_ACKNOWLEDGEMENT",
        id: { notIn: confReviewIds }
      },
    });

    return {
      pendingReviews,
      pendingConfirmations: pendingConfirmationsData.length,
      pendingPips,
      pendingResignations,
      pendingUnauthorizedAbsence,
      totalPending: pendingReviews + pendingConfirmationsData.length + pendingPips,
    };
  }

  async getMyAllowances(employeeId: string) {
    const [activeAllowances, allowanceLetters] = await Promise.all([
      prisma.employeeAllowance.findMany({
        where: { employeeId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.contractAllowanceLetter.findMany({
        where: {
          employeeId,
          isApprovedByGm: true,
        },
        include: {
          review: {
            select: {
              reviewPeriod: true,
            },
          },
        },
        orderBy: { effectiveDate: "desc" },
      }),
    ]);

    return {
      activeAllowances,
      allowanceLetters,
    };
  }

  async findEmployeeBasic(id: string) {
    return prisma.employee.findFirst({
      where: {
        OR: [{ id }, { employeeId: id }],
        isDeleted: false
      },
      select: { id: true },
    });
  }

  async findEmployeeByCriteria(criteria: any) {
    return prisma.employee.findFirst({
      where: { ...criteria, isDeleted: false },
      select: { id: true },
    });
  }

  async getPendingAcknowledgements(employeeId: string) {
    const employeeSelect = {
      id: true,
      fullName: true,
      employeeId: true,
      email: true,
      designation: { select: { title: true } },
      department: { select: { name: true } },
    };

    return prisma.performanceReview.findMany({
      where: {
        employeeId,
        status: { in: ["PENDING_EMPLOYEE_ACKNOWLEDGEMENT"] },
        employee: { isDeleted: false },
      },
      include: {
        supervisor: {
          select: employeeSelect,
        },
        employee: {
          select: employeeSelect,
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getPerformanceHistory(employeeId: string) {
    const employeeSelect = {
      id: true,
      fullName: true,
      employeeId: true,
      email: true,
      designation: { select: { title: true } },
      department: { select: { name: true } },
    };

    const commonInclude = {
      supervisor: {
        select: employeeSelect,
      },
      employee: {
        select: employeeSelect,
      },
    };

    const [reviews, confirmations, pips, adhocReviews] = await Promise.all([
      prisma.performanceReview.findMany({
        where: {
          employeeId,
          isEmployeeAcknowledged: true,
          type: { not: "ADHOC" },

        },
        include: commonInclude,
        orderBy: { updatedAt: "desc" },
      }),
      prisma.employeeConfirmation.findMany({
        where: {
          employeeId,
          isEmployeeAcknowledged: true,
          employee: { isDeleted: false }
        },
        include: {
          review: {
            include: commonInclude,
          },
          employee: {
            select: employeeSelect,
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.employeePIP.findMany({
        where: {
          employeeId,
          OR: [{ isEmployeeAcknowledged: true }, { isOutcomeAcknowledged: true }],
          employee: { isDeleted: false }
        },
        include: {
          supervisor: {
            select: employeeSelect,
          },
          review: {
            include: commonInclude,
          },
          employee: {
            select: employeeSelect,
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.adhocReview.findMany({
        where: {
          employeeId,
          OR: [{ isEmployeeAcknowledged: true }, { isEmployeeFinalSignOff: true }],
        },
        include: commonInclude,
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    return {
      reviews,
      confirmations,
      pips,
      adhocReviews,
    };
  }
}
