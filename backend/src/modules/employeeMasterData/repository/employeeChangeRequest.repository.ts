import {
  EmployeeChangeRequestStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

const LIST_INCLUDE = {
  employee: { select: { id: true, fullName: true, employeeNo: true } },
  candidate: { select: { id: true, fullName: true } },
  requestedBy: { select: { id: true, name: true, role: true } },
  reviewedBy: { select: { id: true, name: true } },
};

export class EmployeeChangeRequestRepository {
  async create(data: Prisma.EmployeeChangeRequestUncheckedCreateInput) {
    return prisma.employeeChangeRequest.create({ data });
  }

  async findById(id: string) {
    return prisma.employeeChangeRequest.findUnique({
      where: { id },
      include: LIST_INCLUDE,
    });
  }

  async findPendingDuplicate(where: Prisma.EmployeeChangeRequestWhereInput) {
    return prisma.employeeChangeRequest.findFirst({
      where: { ...where, status: EmployeeChangeRequestStatus.PENDING },
      select: { id: true },
    });
  }

  async list(
    where: Prisma.EmployeeChangeRequestWhereInput,
    pagination: { skip: number; take: number },
    orderBy: Prisma.EmployeeChangeRequestOrderByWithRelationInput,
  ) {
    const [data, total] = await Promise.all([
      prisma.employeeChangeRequest.findMany({
        where,
        include: LIST_INCLUDE,
        orderBy,
        ...pagination,
      }),
      prisma.employeeChangeRequest.count({ where }),
    ]);
    return { data, total };
  }

  // Only flips a still-pending request, so two reviewers can't both act on it.
  async resolvePending(
    id: string,
    data: {
      status: EmployeeChangeRequestStatus;
      reviewedById: string;
      reviewedAt: Date;
      reviewComment: string | null;
    },
  ) {
    const { count } = await prisma.employeeChangeRequest.updateMany({
      where: { id, status: EmployeeChangeRequestStatus.PENDING },
      data,
    });
    return count > 0;
  }

  async reopen(id: string) {
    return prisma.employeeChangeRequest.update({
      where: { id },
      data: {
        status: EmployeeChangeRequestStatus.PENDING,
        reviewedById: null,
        reviewedAt: null,
        reviewComment: null,
      },
    });
  }
}
