import { prisma } from "../../../lib/prisma";
import {
  EmploymentStatus,
  PIPStatus,
  ReviewStatus,
} from "../../../../prisma/generated/prisma/enums";
import { EmployeePIP } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const employeeVitalSelect = {
  id: true,
  employeeId: true,
  employeeNo: true,
  fullName: true,
  employmentStatus: true,
  designationId: true,
  departmentId: true,
  grade: true,
  employmentType: true,
  workLocation: true,
  commencementDate: true,
  probationPeriod: true,
  divisionCode: true,
  email: true,
};

const reviewSelect = {
  id: true,
  employeeId: true,
  supervisorId: true,
  rating: true,
  evaluationData: true,
  reviewPeriod: true,
  status: true,
  isDivisionApproved: true,
  createdAt: true,
};

const pipSelect = {
  id: true,
  employeeId: true,
  supervisorId: true,
  reviewId: true,
  reason: true,
  startDate: true,
  endDate: true,
  durationDays: true,
  status: true,
  isImproved: true,
  improvementNotes: true,
  isDivisionApproved: true,
  divisionApprovedAt: true,
  isEmployeeAcknowledged: true,
  employeeAcknowledgedAt: true,
  employeeComment: true,
  isOutcomeAcknowledged: true,
  outcomeAcknowledgedAt: true,
  outcomeComment: true,
  divisionComment: true,
  performanceGaps: true,
  objectives: true,
  goals: true,
  successCriteria: true,
  supportingResources: true,
  progressUpdates: true,
  midPointReviewNotes: true,
  midPointReviewDate: true,
  createdAt: true,
  updatedAt: true,
};

export class PIPRepository {
  async findReviewById(reviewId: string) {
    return prisma.performanceReview.findUnique({
      where: { id: reviewId },
      select: reviewSelect,
    });
  }

  async findEmployeeById(employeeId: string) {
    return prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: employeeVitalSelect,
    });
  }

  async findActivePIPByEmployeeId(employeeId: string) {
    return prisma.employeePIP.findFirst({
      where: {
        employeeId,
        status: PIPStatus.ACTIVE,
      },
      select: pipSelect,
    });
  }

  async findPIPById(pipId: string) {
    return prisma.employeePIP.findUnique({
      where: { id: pipId },
      include: {
        employee: {
          select: employeeVitalSelect,
        },
        review: {
          include: {
            confirmations: true,
          },
        },
      },
    });
  }

  async createPIP(data: {
    employeeId: string;
    supervisorId: string;
    reviewId?: string;
    behavioralIssueId?: string;
    reason: string;
    startDate: Date;
    endDate: Date;
    durationDays: number;
    performanceGaps?: string;
    objectives?: string;
    goals?: string;
    successCriteria?: string;
    supportingResources?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: data.employeeId },
        data: {
          employmentStatus: EmploymentStatus.PIP,
        },
      });

      return tx.employeePIP.create({
        data: {
          ...data,
          status: PIPStatus.ACTIVE,
          isEmployeeAcknowledged: !!data.behavioralIssueId, // Auto-acknowledge if it's from behavioral issue
          employeeAcknowledgedAt: data.behavioralIssueId ? new Date() : undefined,
        },
      });
    });
  }

  async updatePIP(pipId: string, data: Partial<EmployeePIP>) {
    const { id: _id, employeeId: _employeeId, supervisorId: _supervisorId, reviewId: _reviewId, ...updateData } = data;
    return prisma.employeePIP.update({
      where: { id: pipId },
      data: updateData as any,
    });
  }

  async findPIPsBySupervisor(supervisorId: string) {
    return prisma.employeePIP.findMany({
      where: { supervisorId, employee: { isDeleted: false } },
      orderBy: { createdAt: "desc" },
      include: {
        employee: {
          select: employeeVitalSelect,
        },
        review: {
          include: {
            confirmations: true,
          },
        },
      },
    });
  }

  async findPIPsBySupervisorPaginated(supervisorId: string, params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = (params.search ?? "").trim().toLowerCase();

    const where: any = { supervisorId, employee: { isDeleted: false } };

    if (search) {
      where.OR = [
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
        { employee: { employeeNo: { contains: search, mode: "insensitive" } } },
        { employee: { email: { contains: search, mode: "insensitive" } } },
        { employee: { nicOrPassport: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.employeePIP.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          employee: {
            select: employeeVitalSelect,
          },
          review: {
            include: {
              confirmations: true,
            },
          },
        },
      }),
      prisma.employeePIP.count({ where }),
    ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findPendingEmployeePIPs(employeeId: string) {
    return prisma.employeePIP.findMany({
      where: {
        employeeId,
        isEmployeeAcknowledged: false,
        status: { in: [PIPStatus.ACTIVE, PIPStatus.EXTENDED] },
        employee: { isDeleted: false },
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            email: true,
            grade: true,
          },
        },
        review: {
          include: {
            supervisor: {
              select: {
                id: true,
                fullName: true,
                email: true,
                employeeId: true,
                employeeNo: true,
                designation: { select: { title: true } },
              },
            },
            employee: {
              select: {
                id: true,
                fullName: true,
                email: true,
                employeeId: true,
                employeeNo: true,
              },
            },
          },
        },
      },
    });
  }

  async acknowledgeEmployeePIP(
    pipId: string,
    employeeId: string,
    comment?: string,
  ) {
    return prisma.employeePIP.update({
      where: { id: pipId, employeeId },
      data: {
        isEmployeeAcknowledged: true,
        employeeAcknowledgedAt: new Date(),
        employeeComment: comment,
      },
    });
  }

  async findEmployeeBasicMinimal(email: string) {
    return prisma.employee.findFirst({
      where: { email, isDeleted: false },
      select: { id: true },
    });
  }

  async findSupervisorById(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      select: { fullName: true },
    });
  }

  async findLinkedReview(id: string) {
    return prisma.performanceReview.findUnique({ where: { id } });
  }

  async updatePIPReviewOutcome(pipId: string, data: {
    improved: boolean;
    notes?: string;
    rating?: number;
  }) {
    return prisma.$transaction(async (tx) => {
      const pip = await tx.employeePIP.findUnique({ where: { id: pipId } });
      if (!pip) throw new ErrorHandler("PIP not found", 404);

      // SPECIAL CASE: Behavioral Issue PIP
      if (pip.behavioralIssueId) {
        // Just restore the employee status to CONFIRMED (Normal)
        await tx.employee.update({
          where: { id: pip.employeeId },
          data: {
            employmentStatus: EmploymentStatus.CONFIRMED,
          },
        });

        return tx.employeePIP.update({
          where: { id: pipId },
          data: {
            status: data.improved ? PIPStatus.CLOSED : PIPStatus.FAILED,
            isImproved: data.improved,
            isDivisionApproved: true, // Auto-approve behavioral PIP closures
            isOutcomeAcknowledged: true,
            improvementNotes: data.notes,
          },
        });
      }

      // STANDARD PERFORMANCE REVIEW PIP
      if (data.improved) {
        if (pip.reviewId) {
          if (!data.rating) throw new ErrorHandler("Rating required for performance PIP completion", 400);

          await tx.performanceReview.update({
            where: { id: pip.reviewId },
            data: {
              rating: data.rating,
              status: ReviewStatus.APPROVED_BY_DIVISION,
              isDivisionApproved: true,
              isEmployeeAcknowledged: true,
              divisionApprovedAt: new Date(),
            },
          });

          await tx.employee.update({
            where: { id: pip.employeeId },
            data: {
              employmentStatus: EmploymentStatus.CONFIRMED,
              employmentType: "PERMANENT",
            },
          });
        }

        return tx.employeePIP.update({
          where: { id: pipId },
          data: {
            status: PIPStatus.SUCCESS,
            isImproved: true,
            isDivisionApproved: false,
            isOutcomeAcknowledged: true,
            improvementNotes: data.notes,
          },
        });
      } else {
        // If PIP failed
        await tx.employeePIP.update({
          where: { id: pipId },
          data: {
            status: PIPStatus.FAILED,
            isImproved: false,
            isDivisionApproved: false,
            improvementNotes: data.notes,
          },
        });

        if (pip.reviewId) {
          const linkedReview = await tx.performanceReview.findUnique({ where: { id: pip.reviewId } });
          const outcome = (linkedReview?.evaluationData as any)?.outcome || {};

          await tx.performanceReview.update({
            where: { id: pip.reviewId },
            data: {
              status: ReviewStatus.PENDING_EMPLOYEE_ACKNOWLEDGEMENT,
              evaluationData: {
                ...(linkedReview?.evaluationData as any),
                outcome: {
                  ...outcome,
                  probationStatus: "DISCONTINUED",
                }
              }
            },
          });
        }
        return { success: true };
      }
    });
  }

  async findApprovedPIPsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = (params.search ?? "").trim().toLowerCase();

    const where: any = { isDivisionApproved: true, employee: { isDeleted: false } };

    if (search) {
      where.OR = [
        { employee: { fullName: { contains: search, mode: "insensitive" } } },
        { employee: { employeeId: { contains: search, mode: "insensitive" } } },
        { employee: { employeeNo: { contains: search, mode: "insensitive" } } },
        { employee: { email: { contains: search, mode: "insensitive" } } },
        { employee: { nicOrPassport: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.employeePIP.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          employee: {
            select: employeeVitalSelect,
          },
          review: {
            include: {
              confirmations: true,
            },
          },
        },
      }),
      prisma.employeePIP.count({ where }),
    ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}