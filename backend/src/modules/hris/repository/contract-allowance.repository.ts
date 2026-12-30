import { prisma } from "../../../lib/prisma";

export class ContractAllowanceRepository {
  async findPendingAllowanceLetters(params: {
    where: any;
    orderBy: any;
    include: any;
    skip?: number;
    take?: number;
  }) {
    return prisma.performanceReview.findMany(params);
  }

  async countPendingAllowanceLetters(where: any) {
    return prisma.performanceReview.count({ where });
  }

  async findReviewById(id: string) {
    return prisma.performanceReview.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: { employee: { include: { designation: true, department: true } } },
    });
  }

  async findDesignationById(id: string) {
    return prisma.designation.findUnique({
      where: { id },
      select: { title: true, level: true },
    });
  }

  async upsertAllowanceLetter(data: any) {
    return prisma.contractAllowanceLetter.upsert({
      where: { reviewId: data.reviewId },
      update: {
        allowanceType: data.allowanceType,
        allowanceAmount: data.allowanceAmount,
        effectiveDate: data.effectiveDate,
        documentFileKey: data.documentFileKey,
        isApprovedByGm: false,
      },
      create: {
        reviewId: data.reviewId,
        employeeId: data.employeeId,
        allowanceType: data.allowanceType,
        allowanceAmount: data.allowanceAmount,
        effectiveDate: data.effectiveDate,
        documentFileKey: data.documentFileKey,
      },
    });
  }

  async findEmployeeAllowance(employeeId: string, allowanceType: string) {
    return prisma.employeeAllowance.findFirst({
      where: {
        employeeId,
        allowanceType,
      },
    });
  }

  async updateEmployeeAllowance(id: string, amount: string) {
    return prisma.employeeAllowance.update({
      where: { id },
      data: { amount },
    });
  }

  async createEmployeeAllowance(data: { employeeId: string; allowanceType: string; amount: string }) {
    return prisma.employeeAllowance.create({
      data,
    });
  }

  async findGms() {
    return prisma.user.findMany({
      where: { role: "GM" as any, isActive: true },
      select: { id: true },
    });
  }

  async findAllowanceLetterByReviewId(reviewId: string) {
    return prisma.contractAllowanceLetter.findUnique({
      where: { reviewId },
      select: { documentFileKey: true, signedDocumentFileKey: true },
    });
  }

  async findAllowanceLetterDetail(reviewId: string) {
    return prisma.contractAllowanceLetter.findUnique({
      where: { reviewId, employee: { isDeleted: false } },
      include: {
        employee: { include: { designation: true, department: true } },
        review: true,
      },
    });
  }

  async updateAllowanceLetter(reviewId: string, data: any) {
    return prisma.contractAllowanceLetter.update({
      where: { reviewId },
      data,
    });
  }
}
