import { prisma } from "../../../lib/prisma";
import {
  UnauthorizedAbsenceStatus,
  AbsenceContactStatus,
  AbsenceLetterStatus,
} from "../../../../prisma/generated/prisma/enums";
import { Prisma } from "../../../../prisma/generated/prisma/client";

const employeeInclude = {
  employee: {
    include: {
      designation: true,
      department: true,
    },
  },
};

const CLOSED_STATUSES = [
  UnauthorizedAbsenceStatus.CLOSED_RETURNED_TO_WORK,
  UnauthorizedAbsenceStatus.CLOSED_TERMINATED,
  UnauthorizedAbsenceStatus.CLOSED_REJECTED,
];

const PENDING_ACTION_STATUSES = [
  UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_DH_APPROVAL,
  UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_HR_PROCESSING,
  UnauthorizedAbsenceStatus.FIRST_NOTICE_PENDING_GM_APPROVAL,
  UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_DH_APPROVAL,
  UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_HR_PROCESSING,
  UnauthorizedAbsenceStatus.FINAL_NOTICE_PENDING_GM_APPROVAL,
  UnauthorizedAbsenceStatus.TERMINATION_PENDING_HR_PROCESSING,
  UnauthorizedAbsenceStatus.TERMINATION_PENDING_GM_APPROVAL,
];

export class UnauthorizedAbsenceRepository {
  findActiveCaseForEmployee(employeeId: string) {
    return prisma.unauthorizedAbsenceCase.findFirst({
      where: {
        employeeId,
        NOT: { status: { in: CLOSED_STATUSES } },
      },
      select: { id: true, status: true },
    });
  }

  create(data: {
    employeeId: string;
    initiatorId: string;
    absenceStartDate: Date;
  }) {
    return prisma.unauthorizedAbsenceCase.create({
      data,
      include: employeeInclude,
    });
  }

  findById(id: string) {
    return prisma.unauthorizedAbsenceCase.findUnique({
      where: { id },
      include: employeeInclude,
    });
  }

  update(id: string, data: Prisma.UnauthorizedAbsenceCaseUpdateInput) {
    return prisma.unauthorizedAbsenceCase.update({
      where: { id },
      data,
      include: employeeInclude,
    });
  }

  findList(params: {
    page: number;
    limit: number;
    employeeId?: string;
    subdivisionCodes?: string[];
    status?: UnauthorizedAbsenceStatus;
  }) {
    const { page, limit, employeeId, subdivisionCodes, status } = params;
    const where: Prisma.UnauthorizedAbsenceCaseWhereInput = {
      ...(employeeId && { employeeId }),
      ...(subdivisionCodes && { employee: { subdivisionCode: { in: subdivisionCodes } } }),
      ...(status && { status }),
    };

    return Promise.all([
      prisma.unauthorizedAbsenceCase.findMany({
        where,
        include: employeeInclude,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.unauthorizedAbsenceCase.count({ where }),
    ]);
  }

  findOpenCasesForCron() {
    return prisma.unauthorizedAbsenceCase.findMany({
      where: {
        NOT: { status: { in: CLOSED_STATUSES } },
      },
    });
  }

  findPendingActionCasesForReminder() {
    return prisma.unauthorizedAbsenceCase.findMany({
      where: { status: { in: PENDING_ACTION_STATUSES } },
      include: employeeInclude,
    });
  }

  findSubDivisionByLobCode(subdivisionCode: string) {
    return prisma.subDivisions.findFirst({
      where: { lobCode: subdivisionCode },
      select: { divisionHeadId: true, hrbpId: true, hrbpHeadId: true, divisionErId: true },
    });
  }
}

export { UnauthorizedAbsenceStatus, AbsenceContactStatus, AbsenceLetterStatus };
