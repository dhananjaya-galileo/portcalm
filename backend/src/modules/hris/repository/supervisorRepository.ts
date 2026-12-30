import { EmploymentStatus } from "../../../../prisma/generated/prisma/enums";
import { prisma } from "../../../lib/prisma";

export class SupervisorRepository {
  /* -------------------------------------------------------------------------- */
  /*                        CANDIDATE RESOLUTION                                */
  /* -------------------------------------------------------------------------- */

  async findEmployeeByUser(user: any) {
    return prisma.employee.findFirst({
      where: {
        OR: [{ employeeId: user.id }, { email: user.email }],
        isDeleted: false,
      },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                             EXISTING METHODS                               */
  /* -------------------------------------------------------------------------- */

  async getSubordinatesBySupervisor(supervisorId: string) {
    return prisma.supervisorMapping.findMany({
      where: {
        supervisorId,
        subordinate: { isDeleted: false },
      },
      include: {
        subordinate: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            designationId: true,
            departmentId: true,
            divisionCode: true,
            subdivisionCode: true,
            email: true,
            contactNumber: true,
            commencementDate: true,
            probationPeriod: true,
            isExpat: true,
          },
        },
      },
    });
  }

  async findSubordinateById(supervisorId: string, employeeId: string) {
    const mapping = await prisma.supervisorMapping.findFirst({
      where: {
        supervisorId,
        subordinateId: employeeId,
        subordinate: { isDeleted: false },
      },
      include: {
        subordinate: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            designationId: true,
            departmentId: true,
            divisionCode: true,
            subdivisionCode: true,
            email: true,
            contactNumber: true,
            commencementDate: true,
            probationPeriod: true,
            contractEndDate: true,
            isExpat: true,
            activeCarder: true,
            employmentStatus: true,
            designation: { select: { id: true, title: true } },
            department: { select: { id: true, name: true } },
          },
        },
      },
    });

    return mapping?.subordinate ?? null;
  }

  /**
   * Get subordinates by supervisor with search, pagination, and designation/department join
   */
  async getSubordinatesBySupervisorPaginated(
    supervisorId: string,
    params: { search?: string; page?: number; limit?: number }
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;

    const search = params.search?.trim().toLowerCase();
    const subordinateWhere: Record<string, unknown> = { isDeleted: false };
    if (search && search.length > 0) {
      subordinateWhere.OR = [
        { fullName: { contains: search, mode: "insensitive" as const } },
        { employeeId: { contains: search, mode: "insensitive" as const } },
        { email: { contains: search, mode: "insensitive" as const } },
        { nicOrPassport: { contains: search, mode: "insensitive" as const } },
        { designation: { title: { contains: search, mode: "insensitive" as const } } },
        { department: { name: { contains: search, mode: "insensitive" as const } } },
      ];
    }
    const mappingWhere = {
      supervisorId,
      subordinate: subordinateWhere,
    };

    const [rows, total] = await Promise.all([
      prisma.supervisorMapping.findMany({
        where: mappingWhere,
        skip,
        take: limit,
        orderBy: [{ subordinate: { fullName: "asc" } }],
        include: {
          subordinate: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              employeeNo: true,
              designationId: true,
              departmentId: true,
              divisionCode: true,
              subdivisionCode: true,
              email: true,
              contactNumber: true,
              commencementDate: true,
              probationPeriod: true,
              contractEndDate: true,
              isExpat: true,
              activeCarder: true,
              employmentStatus: true,
              designation: { select: { id: true, title: true } },
              department: { select: { id: true, name: true } },
              resignations: {
                where: {
                  status: {
                    in: ["PENDING_DIVISION_ER", "PENDING_SUPERVISOR_APPROVAL", "PENDING_DIVISION_HEAD_APPROVAL", "APPROVED"],
                  },
                },
                select: { id: true, status: true, reason: true },
              },
              discontinuations: {
                select: {
                  id: true,
                  status: true,
                  isGmSignedServiceLetter: true,
                  reason: true,
                },
              },
              employeeReviews: {
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { id: true, status: true, createdAt: true },
              },
            },
          },
        },
      }),
      prisma.supervisorMapping.count({
        where: mappingWhere,
      }),
    ]);

    return {
      data: rows.map((r) => {
        const sub = r.subordinate;
        const reviews = sub.employeeReviews || [];

        // Block review if resignation is fully approved or discontinuation is well underway
        const activeResignation = sub.resignations?.find(res =>
          ["PENDING_DIVISION_ER", "PENDING_SUPERVISOR_APPROVAL", "PENDING_DIVISION_HEAD_APPROVAL", "APPROVED"].includes(res.status)
        );

        // We block reviews if the resignation is APPROVED or if there is any active discontinuation
        // Or if GM has already signed the service letter.
        const activeDiscontinuation = (sub as any).discontinuations?.[0];

        const isResigned = activeResignation?.status === "APPROVED";
        const isDiscontinued = !!activeDiscontinuation;
        const isServiceLetterSigned = activeDiscontinuation?.isGmSignedServiceLetter === true;

        const isInactive = sub.activeCarder === false;

        // Block if resigned (approved) OR service letter signed OR deactivated
        const isReviewBlocked = isResigned || isServiceLetterSigned || isInactive;

        const { employeeReviews: _employeeReviews, ...rest } = sub;
        return {
          ...rest,
          employeeReviews: reviews,
          isReviewBlocked,
          exitReason: isResigned ? "RESIGNED" : isDiscontinued ? "TERMINATED" : null,
        };
      }),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findEmployeeById(employeeId: string) {
    return prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
    });
  }

  async updateEmploymentStatus(employeeId: string, status: EmploymentStatus) {
    return prisma.employee.update({
      where: { id: employeeId },
      data: { employmentStatus: status },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                         DASHBOARD METHODS                                  */
  /* -------------------------------------------------------------------------- */

  async findReviewsBySupervisor(supervisorId: string) {
    return prisma.performanceReview.findMany({
      where: { supervisorId, employee: { isDeleted: false } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        type: true,
        employeeId: true,
        rating: true,
        status: true,
        reviewPeriod: true,
        divisionComment: true,
        evaluationData: true,
        remarks: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            grade: true,
            designationId: true,
            departmentId: true,
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
        confirmations: {
          select: {
            id: true,
          },
        },
        pips: {
          select: {
            id: true,
            status: true,
            isDivisionApproved: true,
          },
        },
        discontinuation: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });
  }

  async findPIPsBySupervisor(supervisorId: string) {
    return prisma.employeePIP.findMany({
      where: { supervisorId, employee: { isDeleted: false } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        employeeId: true,
        supervisorId: true,
        startDate: true,
        endDate: true,
        status: true,
        durationDays: true,
        reason: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            employmentStatus: true,
            grade: true,
            designationId: true,
            departmentId: true,
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
        review: {
          select: {
            rating: true,
            reviewPeriod: true,
          },
        },
      },
    });
  }

  async findConfirmationsBySupervisor(supervisorIds: string | string[]) {
    const ids = Array.isArray(supervisorIds) ? supervisorIds : [supervisorIds];
    return prisma.employeeConfirmation.findMany({
      where: {
        supervisorId: { in: ids },
        employee: { isDeleted: false },

      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        reviewId: true,
        ratingSnapshot: true,
        comment: true,
        recommendedStatus: true,
        isSalaryIncrement: true,
        isPromotion: true,
        isDivisionApproved: true,
        divisionComment: true,
        divisionApprovedAt: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            employmentStatus: true,
            grade: true,
            designationId: true,
            departmentId: true,
            designation: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });
  }

  async getRecentActivity(supervisorId: string | string[], limit: number = 5) {
    const ids = Array.isArray(supervisorId) ? supervisorId : [supervisorId];
    const [reviews, pips, confirmations] = await Promise.all([
      prisma.performanceReview.findMany({
        where: { supervisorId: { in: ids }, employee: { isDeleted: false } },
        orderBy: { updatedAt: "desc" },
        take: limit,
        include: { employee: { select: { fullName: true } } },
      }),
      prisma.employeePIP.findMany({
        where: { supervisorId: { in: ids }, employee: { isDeleted: false } },
        orderBy: { updatedAt: "desc" },
        take: limit,
        include: { employee: { select: { fullName: true } } },
      }),
      prisma.employeeConfirmation.findMany({
        where: { supervisorId: { in: ids }, employee: { isDeleted: false } },
        orderBy: { updatedAt: "desc" },
        take: limit,
        include: { employee: { select: { fullName: true } } },
      }),
    ]);

    const activities = [
      ...reviews.map((r) => ({
        id: r.id,
        type: "REVIEW",
        title: "Performance Review",
        action: r.status,
        employeeName: r.employee.fullName,
        date: r.updatedAt,
      })),
      ...pips.map((p) => ({
        id: p.id,
        type: "PIP",
        title: "PIP",
        action: p.status,
        employeeName: p.employee.fullName,
        date: p.updatedAt,
      })),
      ...confirmations.map((c) => ({
        id: c.id,
        type: "CONFIRMATION",
        title: "Confirmation",
        action: c.isDivisionApproved ? "APPROVED" : "PENDING",
        employeeName: c.employee.fullName,
        date: c.updatedAt,
      })),
    ];

    return activities
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, limit);
  }
}