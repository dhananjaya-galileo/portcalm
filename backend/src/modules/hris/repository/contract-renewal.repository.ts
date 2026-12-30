import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";

export class ContractRenewalRepository {
  async findByReviewId(reviewId: string) {
    return prisma.performanceReview.findUnique({
      where: { id: reviewId, employee: { isDeleted: false } },
      include: {
        employee: {
          include: {
            designation: { select: { title: true, level: true } },
            department: { select: { name: true } },
            documents: {
              orderBy: { uploadedAt: "desc" },
            },
          },
          select: {
            joiningDate: true,
            contractEndDate: true,
          }
        },
        recommendedDesignation: { select: { title: true, level: true } },
        allowanceLetter: true,
      },
    });
  }

  async getPending() {
    return prisma.performanceReview.findMany({
      where: {
        type: "CONTRACT_RENEWAL",
        status: "APPROVED_BY_DIVISION",
        employee: { isExpat: false, isDeleted: false },
      },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeId: true,
            employeeNo: true,
            designation: { select: { title: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getPendingPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = (params.search ?? "").trim().toLowerCase();

    const where: any = {
      type: "CONTRACT_RENEWAL",
      status: "APPROVED_BY_DIVISION",
      employee: { isExpat: false, isDeleted: false },
    };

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
      prisma.performanceReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              employeeNo: true,
              designation: { select: { title: true } },
            },
          },
        },
      }),
      prisma.performanceReview.count({ where }),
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

  async updateEvaluationData(reviewId: string, data: any) {
    const review = await prisma.performanceReview.findUnique({
      where: { id: reviewId },
      select: { evaluationData: true },
    });

    const currentData = (review?.evaluationData as any) || {};
    const newData = { ...currentData, ...data };

    return prisma.performanceReview.update({
      where: { id: reviewId },
      data: { evaluationData: newData },
    });
  }

  async findDivisionByProductCode(productCode: string) {
    return prisma.divisions.findFirst({
      where: { productCode },
    });
  }

  async upsertEmployeeDocument(key: string, data: any) {
    return prisma.employeeDocument.upsert({
      where: { fileKey: key },
      update: { ...data, fileKey: key },
      create: { ...data, fileKey: key },
    });
  }

  async createEmployeeDocument(data: any) {
    return prisma.employeeDocument.create({
      data,
    });
  }

  async findActiveGMs() {
    return prisma.user.findMany({
      where: { role: Role.GM, isActive: true },
      select: { id: true },
    });
  }

  async updateEmployee(id: string, data: any) {
    return prisma.employee.update({
      where: { id },
      data,
    });
  }
}