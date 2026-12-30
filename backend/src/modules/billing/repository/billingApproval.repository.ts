import { Prisma } from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

export class BillingApprovalRepository {
  async create(
    data: {
      reportId: string;
      stepOrder: number;
      stepLabel: string;
      action: "APPROVED" | "REJECTED";
      approvedById: string;
      approverName?: string;
      approverRole?: string;
      signatureData?: string;
      notes?: string;
      version?: number;
      isVersionApproval?: boolean;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = (tx as any) || prisma;
    return client.billingReportApproval.create({ data });
  }

  async findByReportId(reportId: string, tx?: Prisma.TransactionClient) {
    const client = (tx as any) || prisma;
    return client.billingReportApproval.findMany({
      where: { reportId },
      orderBy: { approvedAt: "asc" },
    });
  }

  async deleteApprovedByStep(reportId: string, stepOrder: number, tx?: Prisma.TransactionClient) {
    const client = (tx as any) || prisma;
    return client.billingReportApproval.deleteMany({
      where: { reportId, stepOrder, action: "APPROVED" },
    });
  }

  async countByUserId(userId: string) {
    return (prisma as any).billingReportApproval.count({ where: { approvedById: userId } });
  }

  async findByUserId(userId: string, pagination?: { skip: number; limit: number }) {
    return (prisma as any).billingReportApproval.findMany({
      where: { approvedById: userId },
      orderBy: { approvedAt: "desc" },
      ...(pagination && { skip: pagination.skip, take: pagination.limit }),
      include: {
        report: {
          select: {
            id: true,
            billingPeriodId: true,
            divisionCode: true,
            subdivisionCode: true,
            billingCategory: true,
            status: true,
            totalAmount: true,
            employeeCount: true,
            billingPeriod: { select: { billingMonth: true, startDate: true, endDate: true } },
          },
        },
      },
    });
  }
}
