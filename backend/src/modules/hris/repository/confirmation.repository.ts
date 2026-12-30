import { prisma } from "../../../lib/prisma";
import { EmploymentStatus } from "../../../../prisma/generated/prisma/enums";

export class ConfirmationRepository {
  async findPerformanceReviewById(id: string) {
    return prisma.performanceReview.findUnique({
      where: { id },
    });
  }

  async findEmployeeById(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
    });
  }

  async findExistingConfirmation(employeeId: string, reviewId: string) {
    return prisma.employeeConfirmation.findFirst({
      where: {
        employeeId,
        reviewId,
        recommendedStatus: {
          in: ["CONFIRMED", "PIP", "PROBATION", "DISCONTINUED"],
        },
      },
    });
  }

  async updateEmployeeStatus(id: string, status: EmploymentStatus, extra: any = {}) {
    return prisma.employee.update({
      where: { id },
      data: {
        employmentStatus: status,
        ...extra
      },
    });
  }

  async findEmployeeWithDesignation(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      include: {
        designation: true,
      },
    });
  }

  async upsertConfirmation(reviewId: string, data: any) {
    return prisma.employeeConfirmation.upsert({
      where: { reviewId },
      update: data,
      create: data,
    });
  }

  async findSuccessfulPip(reviewId: string, employeeId: string) {
    return prisma.employeePIP.findFirst({
      where: {
        reviewId,
        employeeId,
        status: { in: ["SUCCESS", "CLOSED"] },
        isImproved: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async findActivePipByEmployeeId(employeeId: string) {
    return prisma.employeePIP.findFirst({
      where: {
        employeeId,
        status: { in: ["ACTIVE", "EXTENDED"] },
      },
    });
  }

  async findConfirmationById(id: string) {
    return prisma.employeeConfirmation.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            email: true,
            divisionCode: true,
            employeeId: true,
          },
        },
      },
    });
  }

  async approveConfirmation(id: string, comment?: string) {
    return prisma.employeeConfirmation.update({
      where: { id },
      data: {
        isDivisionApproved: true,
        divisionApprovedAt: new Date(),
        divisionComment: comment,
      },
    });
  }

  async findApprovedConfirmations() {
    return prisma.employeeConfirmation.findMany({
      where: { isDivisionApproved: true, employee: { isDeleted: false } },
      include: {
        employee: {
          include: {
            designation: true,
            department: true,
          },
        },
      },
      orderBy: { divisionApprovedAt: "desc" },
    });
  }

  private async getAccessibleSubdivisions(userId: string, role: string): Promise<string[] | null> {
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

  async findApprovedConfirmationsPaginated(params: { page: number, limit: number, search?: string, userId?: string, role?: string }) {
    const { page, limit, search, userId, role } = params;
    const skip = (page - 1) * limit;

    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;

    const where: any = { isDivisionApproved: true, employee: { isDeleted: false } };

    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes } };
    }

    if (search) {
      where.employee = {
        ...where.employee,
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
        ],
        isDeleted: false,
      };
    }

    const [data, total] = await Promise.all([
      prisma.employeeConfirmation.findMany({
        where,
        include: {
          employee: {
            include: {
              designation: true,
              department: true,
            },
          },
        },
        orderBy: { divisionApprovedAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.employeeConfirmation.count({ where }),
    ]);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findDesignationByTitleAndLevel(title: string, level: string) {
    return prisma.designation.findFirst({
      where: { title, level: level as any },
    });
  }

  async findDesignationById(id: string) {
    return prisma.designation.findUnique({
      where: { id },
    });
  }

  async createChangeLog(data: any) {
    return prisma.confirmationChangeLog.create({
      data,
    });
  }

  async updateChangeLog(id: string, data: any) {
    return prisma.confirmationChangeLog.update({
      where: { id },
      data,
    });
  }

  async findConfirmationWithEmployee(id: string) {
    return prisma.employeeConfirmation.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: {
        employee: {
          include: {
            designation: true,
          },
        },
      },
    });
  }

  async findEmployeeDetailForLetter(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        nameWithInitials: true,
        email: true,
        grade: true,
        currencyType: true,
        commencementDate: true,
        workLocation: true,
        positionAppliedFor: true,
        permanentAddress: true,
        residentialAddress: true,
        gender: true,
        probationPeriod: true,
        subdivisionCode: true,
        nicOrPassport: true,
        designation: { select: { title: true, level: true } },
        department: { select: { name: true } },
        allowances: { select: { amount: true, allowanceType: true, currencyType: true } },
      },
    });
  }

  /** Latest processed payroll row — uses stored grossSalary from payroll runs. */
  async findLatestPayrollForLetter(employeeId: string) {
    return prisma.payroll.findFirst({
      where: { employeeId },
      orderBy: { createdAt: "desc" },
      select: { grossSalary: true, basicSalary: true },
    });
  }

  async findChangeLogById(id: string) {
    return prisma.confirmationChangeLog.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: {
        employee: {
          include: {
            designation: true,
          },
        },
      },
    });
  }

  async findConfirmedEmployees(where: any, skip: number, limit: number, userId?: string, role?: string) {
    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;
    if (lobCodes) {
      where.subdivisionCode = { in: lobCodes };
    }

    return prisma.employee.findMany({
      where: { ...where, isDeleted: false },
      skip,
      take: limit,
      orderBy: [
        { updatedAt: "desc" },
        { fullName: "asc" },
      ],
      select: {
        id: true,
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        basicSalary: true,
        currencyType: true,
        grade: true,
        employmentStatus: true,
        designation: {
          select: { title: true, level: true },
        },
        department: {
          select: { name: true },
        },
        employeeConfirmations: {
          where: {
            isDivisionApproved: true,
            recommendedStatus: EmploymentStatus.CONFIRMED,
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            isSalaryIncrement: true,
            isPromotion: true,
            recommendedDesignationId: true,
            salaryIncrementAmount: true,
            recommendedDesignation: {
              select: { title: true, level: true },
            },
            effectiveDate: true,
            review: {
              select: {
                type: true,
                evaluationData: true,
                isSalaryAdjustmentRecommended: true,
                isPromotionRecommended: true,
                salaryIncrementAmount: true,
              },
            },
            changeLogs: {
              select: {
                id: true,
                documentType: true,
                documentFileKey: true,
                signedDocumentFileKey: true,
              },
              orderBy: { appliedAt: "desc" },
              take: 1,
            },
          },
        },
      },
    });
  }

  async countConfirmedEmployees(where: any) {
    return prisma.employee.count({ where: { ...where, isDeleted: false } });
  }

  async findChangeLogsPaginated(where: any, skip: number, limit: number, userId?: string, role?: string) {
    const lobCodes = userId && role ? await this.getAccessibleSubdivisions(userId, role) : null;
    if (lobCodes) {
      where.employee = { subdivisionCode: { in: lobCodes }, isDeleted: false };
    }

    return prisma.confirmationChangeLog.findMany({
      where,
      orderBy: { appliedAt: "desc" },
      skip,
      take: limit,
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            email: true,
            currencyType: true,
          },
        },
        confirmation: {
          select: {
            review: {
              select: {
                type: true,
              },
            },
          },
        },
      },
    });
  }

  async countChangeLogs(where: any) {
    return prisma.confirmationChangeLog.count({ where });
  }

  async findChangeLogWithSignKeys(id: string) {
    return prisma.confirmationChangeLog.findUnique({
      where: { id },
      select: { documentFileKey: true, signedDocumentFileKey: true },
    });
  }

  async findChangeLogForPdf(id: string) {
    return prisma.confirmationChangeLog.findUnique({
      where: { id },
      select: {
        employeeId: true,
        documentFileKey: true,
        signedDocumentFileKey: true,
      },
    });
  }

  async findChangeLogDetailForApproval(id: string) {
    return prisma.confirmationChangeLog.findUnique({
      where: { id },
      select: {
        id: true,
        employeeId: true,
        approvedBySeniorManagerId: true,
        documentFileKey: true,
        previousSalary: true,
        newSalary: true,
        salaryIncrementAmount: true,
        previousLevel: true,
        newLevel: true,
        previousDesignationTitle: true,
        newDesignationTitle: true,
        appliedAt: true,
        effectiveDate: true,
        documentType: true,
        terminationDate: true,
        lastWorkingDate: true,
        contractClause: true,
        requestorName: true,
        requestorAddress: true,
      },
    });
  }

  async findEmployeeByEmailMinimal(email: string) {
    return prisma.employee.findFirst({
      where: { email, isDeleted: false },
      select: { id: true },
    });
  }

  async findPendingAcknowledgements(employeeId: string) {
    return prisma.employeeConfirmation.findMany({
      where: {
        employeeId,
        isEmployeeAcknowledged: false,
        employee: { isDeleted: false },
      },
      include: {
        employee: true,
        review: {
          include: {
            supervisor: true,
            employee: true,
          },
        },
      },
    });
  }

  async acknowledgeConfirmation(id: string, employeeId: string, comment?: string, isOneOnOneDiscussion: boolean = false) {
    return prisma.employeeConfirmation.update({
      where: { id, employeeId },
      data: {
        isEmployeeAcknowledged: true,
        employeeAcknowledgedAt: new Date(),
        employeeComment: comment,
        isOneOnOneDiscussion,
      },
    });
  }

  async requestCorrections(id: string, comment?: string) {
    return prisma.employeeConfirmation.update({
      where: { id },
      data: {
        isEmployeeAcknowledged: false, // Force re-acknowledgment
        isDivisionApproved: false,
        divisionComment: comment,
      },
    });
  }

  async resubmit(id: string) {
    return prisma.employeeConfirmation.update({
      where: { id },
      data: {
        isEmployeeAcknowledged: false,
      },
    });
  }

  async findSupervisorEmail(id: string) {
    return prisma.employee.findUnique({
      where: { id, isDeleted: false },
      select: { email: true },
    });
  }
}