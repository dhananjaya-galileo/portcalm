import { BillingCategory, Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../../lib/prisma";

export class BillingReportRepository {
  async findById(id: string, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).billingReport.findUnique({ where: { id } });
  }

  async findByKey(
    key: { billingPeriodId: string; divisionCode: string; subdivisionCode: string; billingCategory: BillingCategory },
    tx?: Prisma.TransactionClient,
  ) {
    return getPrismaClient(tx).billingReport.findUnique({
      where: { billingPeriodId_divisionCode_subdivisionCode_billingCategory: key },
    });
  }

  // Aggregate revenue reports use their category as the divisionCode. Latest one when no period is given.
  async findAggregateWithPeriod(billingCategory: BillingCategory, billingPeriodId?: string) {
    return getPrismaClient().billingReport.findFirst({
      where: { billingCategory, divisionCode: billingCategory, ...(billingPeriodId && { billingPeriodId }) },
      orderBy: { createdAt: "desc" },
      include: { billingPeriod: { select: { id: true, billingMonth: true, startDate: true, endDate: true } } },
    });
  }

  async create(data: Prisma.BillingReportUncheckedCreateInput, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).billingReport.create({ data });
  }

  async update(id: string, data: Prisma.BillingReportUncheckedUpdateInput, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).billingReport.update({ where: { id }, data });
  }

  async findForApprovalTracker(
    scopes: { billingPeriodId: string; billingCategories: readonly BillingCategory[]; subdivisionCodes?: string[] }[],
  ) {
    return getPrismaClient().billingReport.findMany({
      where: {
        OR: scopes.map(({ billingPeriodId, billingCategories, subdivisionCodes }) => ({
          billingPeriodId,
          billingCategory: { in: [...billingCategories] },
          ...(subdivisionCodes && { subdivisionCode: { in: subdivisionCodes } }),
        })),
      },
      select: {
        id: true,
        billingPeriodId: true,
        divisionCode: true,
        subdivisionCode: true,
        billingCategory: true,
        status: true,
        currentVersion: true,
        billingPeriod: { select: { billingMonth: true, startDate: true, endDate: true } },
        approvals: {
          where: { isVersionApproval: false },
          orderBy: { approvedAt: "desc" },
          take: 1,
          select: { action: true, approverName: true, approverRole: true, approvedAt: true, notes: true },
        },
      },
    });
  }

  async findPendingWithPeriod(
    where: Prisma.BillingReportWhereInput,
    pagination?: { skip: number; limit: number },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const [data, total] = await Promise.all([
      client.billingReport.findMany({
        where,
        include: {
          billingPeriod: { select: { id: true, billingMonth: true, startDate: true, endDate: true } },
          approvals: {
            where: { action: "REJECTED", isVersionApproval: false },
            orderBy: { approvedAt: "desc" },
            take: 1,
            select: { approverName: true, approverRole: true, stepLabel: true, approvedAt: true },
          },
        },
        orderBy: { createdAt: "desc" },
        ...(pagination && { skip: pagination.skip, take: pagination.limit }),
      }),
      pagination ? client.billingReport.count({ where }) : Promise.resolve(0),
    ]);

    return { data, total: pagination ? total : data.length };
  }
}
