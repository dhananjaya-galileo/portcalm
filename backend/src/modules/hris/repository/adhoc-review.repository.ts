import { AdhocReviewStatus } from "../../../../prisma/generated/prisma/enums";
import { prisma } from "../../../lib/prisma";

export class AdhocReviewRepository {
  private readonly include = {
    employee: {
      select: {
        id: true,
        fullName: true,
        employeeId: true,
        employeeNo: true,
        email: true,
        currencyType: true,
        subdivisionCode: true,
        designation: { select: { id: true, title: true, level: true } },
        department: { select: { id: true, name: true } },
      },
    },
    supervisor: {
      select: {
        id: true,
        fullName: true,
        employeeId: true,
        employeeNo: true,
        email: true,
        designation: { select: { title: true } },
      },
    },
    recommendedDesignation: {
      select: { id: true, title: true, level: true },
    },
    cancelWithdrawRequestedBy: {
      select: { id: true, name: true, email: true, role: true },
    },
    cancelWithdrawDecisionBy: {
      select: { id: true, name: true, email: true, role: true },
    },
  };

  async create(data: {
    supervisorId: string;
    employeeId: string;
    rating: number;
    remarks?: string;
    evaluationData?: any;
    reviewPeriod: string;
    isPromotionRecommended?: boolean;
    isSalaryAdjustmentRecommended?: boolean;
    salaryIncrementAmount?: number;
    recommendedDesignationId?: string;
    effectiveDate?: Date;
  }) {
    return prisma.adhocReview.create({
      data: {
        supervisorId: data.supervisorId,
        employeeId: data.employeeId,
        rating: data.rating,
        remarks: data.remarks,
        evaluationData: data.evaluationData,
        reviewPeriod: data.reviewPeriod,
        isPromotionRecommended: data.isPromotionRecommended ?? false,
        isSalaryAdjustmentRecommended: data.isSalaryAdjustmentRecommended ?? false,
        salaryIncrementAmount: data.salaryIncrementAmount,
        recommendedDesignationId: data.recommendedDesignationId,
        effectiveDate: data.effectiveDate,
        status: AdhocReviewStatus.PENDING_EMPLOYEE_ACKNOWLEDGEMENT,
      },
      include: this.include,
    });
  }

  async findById(id: string) {
    return prisma.adhocReview.findUnique({
      where: { id },
      include: this.include,
    });
  }

  /** All adhoc reviews created by a supervisor */
  async findBySupervisor(supervisorId: string) {
    return prisma.adhocReview.findMany({
      where: {
        supervisorId,
        employee: { isDeleted: false },
      },
      include: this.include,
      orderBy: { createdAt: "desc" },
    });
  }

  private static readonly IN_PROGRESS_STATUSES: AdhocReviewStatus[] = [
    AdhocReviewStatus.DRAFT,
    AdhocReviewStatus.PENDING_EMPLOYEE_ACKNOWLEDGEMENT,
    AdhocReviewStatus.PENDING_DIVISION_APPROVAL,
    AdhocReviewStatus.CORRECTION_REQUIRED,
    AdhocReviewStatus.PENDING_EMPLOYEE_FINAL_SIGN_OFF,
    AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL,
  ];

  /** Adhoc reviews created by a supervisor, filtered by status group and paginated server-side */
  async findBySupervisorPaginated(
    supervisorId: string,
    params: { statusGroup?: "IN_PROGRESS" | "APPROVED" | "CANCELLED" | "ALL"; page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const statusFilter =
      params.statusGroup === "APPROVED"
        ? { status: AdhocReviewStatus.APPROVED_BY_DIVISION }
        : params.statusGroup === "CANCELLED"
          ? { status: AdhocReviewStatus.CANCELLED }
          : params.statusGroup === "IN_PROGRESS"
            ? { status: { in: AdhocReviewRepository.IN_PROGRESS_STATUSES } }
            : {};

    const search = params.search?.trim();
    const where = {
      supervisorId,
      employee: {
        isDeleted: false,
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: "insensitive" as const } },
                { employeeNo: { contains: search, mode: "insensitive" as const } },
              ],
            }
          : {}),
      },
      ...statusFilter,
    };

    const [data, total] = await Promise.all([
      prisma.adhocReview.findMany({
        where,
        include: this.include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.adhocReview.count({ where }),
    ]);

    return {
      data,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  /** All adhoc reviews pending this employee's acknowledgement */
  async findPendingForEmployee(employeeId: string) {
    return prisma.adhocReview.findMany({
      where: {
        employeeId,
        employee: { isDeleted: false },
        status: {
          in: [
            AdhocReviewStatus.PENDING_EMPLOYEE_ACKNOWLEDGEMENT,
            AdhocReviewStatus.PENDING_EMPLOYEE_FINAL_SIGN_OFF,
          ],
        },
      },
      include: this.include,
      orderBy: { createdAt: "desc" },
    });
  }

  /** All adhoc reviews pending Division Head approval */
  async findPendingForDivisionHead() {
    return prisma.adhocReview.findMany({
      where: {
        employee: { isDeleted: false },
        status: {
          in: [
            AdhocReviewStatus.PENDING_DIVISION_APPROVAL,
            AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL,
          ],
        },
      },
      include: this.include,
      orderBy: { createdAt: "desc" },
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
        { status: AdhocReviewStatus.CANCELLED },
      ],
    };

    const [data, total, pendingCount] = await Promise.all([
      prisma.adhocReview.findMany({
        where,
        include: this.include,
        orderBy: { updatedAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.adhocReview.count({ where }),
      prisma.adhocReview.count({ where: { employee: employeeWhere, cancelWithdrawStatus: "PENDING_APPROVAL" } }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit), pendingCount };
  }

  /** All adhoc reviews approved by Division Head */
  async findApprovedForDivisionHead() {
    return prisma.adhocReview.findMany({
      where: {
        employee: { isDeleted: false },
        status: AdhocReviewStatus.APPROVED_BY_DIVISION,
      },
      include: this.include,
      orderBy: { divisionApprovedAt: "desc" },
    });
  }

  /** All adhoc reviews (admin / HR view) */
  async findAll(params?: { page?: number; limit?: number; search?: string }) {
    const page = params?.page ?? 1;
    const limit = params?.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = params?.search
      ? {
        employee: {
          isDeleted: false,
          OR: [
            { fullName: { contains: params.search, mode: "insensitive" as const } },
            { employeeNo: { contains: params.search, mode: "insensitive" as const } },
            { email: { contains: params.search, mode: "insensitive" as const } },
            { nicOrPassport: { contains: params.search, mode: "insensitive" as const } },
          ],
        },
      }
      : { employee: { isDeleted: false } };

    const [data, total] = await Promise.all([
      prisma.adhocReview.findMany({
        where,
        include: this.include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.adhocReview.count({ where }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateStatus(id: string, status: AdhocReviewStatus, extra?: Record<string, any>) {
    return prisma.adhocReview.update({
      where: { id },
      data: { status, ...extra },
      include: this.include,
    });
  }
}
