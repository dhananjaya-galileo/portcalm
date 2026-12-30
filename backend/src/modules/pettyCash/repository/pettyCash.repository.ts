import {
  Prisma,
  PettyCash,
  PettyCashStatus,
  ApprovalRole,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class PettyCashRepository extends BaseRepository<PettyCash> {
  private defaultIncludes() {
    return {
      receipts: true,
      ledgerEntries: true,
      approvals: { orderBy: { level: "asc" as const } },
      approvalTransactions: { orderBy: { actedAt: "asc" as const } },
      fxRate: true,
      rvBatch: { include: { workOrder: true, division: true, items: true } },
      hcuBatch: { include: { workOrder: true, division: true, items: true } },
      leBatch: { include: { workOrder: true, division: true, items: true } },
    };
  }

  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCash | null> {
    const client = getPrismaClient(tx);
    return client.pettyCash.findUnique({
      where: { id },
      include: this.defaultIncludes(),
    });
  }

  async findByBatchId(
    batchId: string,
    workOrderType: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCash | null> {
    const client = getPrismaClient(tx);
    const batchFilter =
      workOrderType === "RV"
        ? { rvBatch: { id: batchId } }
        : workOrderType === "HCU"
          ? { hcuBatch: { id: batchId } }
          : { leBatch: { id: batchId } };

    return client.pettyCash.findFirst({
      where: batchFilter,
      include: this.defaultIncludes(),
    });
  }

  async findAll(
    filters: {
      status?: PettyCashStatus;
      search?: string;
    } = {},
    pagination?: { skip: number; limit: number },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const where: Prisma.PettyCashWhereInput = {};

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.search) {
      where.OR = [
        { pettyCashRefNo: { contains: filters.search, mode: "insensitive" } },
        { id: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      client.pettyCash.findMany({
        where,
        include: this.defaultIncludes(),
        orderBy: { createdAt: "desc" },
        ...(pagination && { skip: pagination.skip, take: pagination.limit }),
      }),
      client.pettyCash.count({ where }),
    ]);

    return { data, total };
  }

  async create(
    data: Prisma.PettyCashCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCash> {
    const client = getPrismaClient(tx);
    return client.pettyCash.create({
      data,
      include: this.defaultIncludes(),
    });
  }

  async update(
    id: string,
    data: Prisma.PettyCashUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCash> {
    const client = getPrismaClient(tx);
    return client.pettyCash.update({
      where: { id },
      data,
      include: this.defaultIncludes(),
    });
  }

  async updateStatus(
    id: string,
    status: PettyCashStatus,
    extra?: Prisma.PettyCashUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCash> {
    const client = getPrismaClient(tx);
    return client.pettyCash.update({
      where: { id },
      data: { status, ...extra },
      include: this.defaultIncludes(),
    });
  }

  async delete(id: string, tx?: Prisma.TransactionClient): Promise<PettyCash> {
    const client = getPrismaClient(tx);
    return client.pettyCash.delete({
      where: { id },
    });
  }

  async findByStatus(
    status: PettyCashStatus,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCash[]> {
    const client = getPrismaClient(tx);
    return client.pettyCash.findMany({
      where: { status },
      include: this.defaultIncludes(),
      orderBy: { createdAt: "desc" },
    });
  }

  async exists(id: string, tx?: Prisma.TransactionClient): Promise<boolean> {
    const client = getPrismaClient(tx);
    const count = await client.pettyCash.count({ where: { id } });
    return count > 0;
  }

  async getPendingCountByRole(
    approvalRole: ApprovalRole,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const client = getPrismaClient(tx);
    return client.pettyCash.count({
      where: {
        status: "PENDING",
      },
    });
  }

  async getStats(tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const [byStatus, totalAgg] = await Promise.all([
      client.pettyCash.groupBy({
        by: ["status"],
        _count: { id: true },
        _sum: { amountUsd: true, amountLkr: true },
      }),
      client.pettyCash.aggregate({
        _count: { id: true },
        _sum: { amountUsd: true, amountLkr: true },
      }),
    ]);
    const byStatusMap: Record<
      string,
      { count: number; amountUsd: number; amountLkr: number }
    > = {};
    for (const row of byStatus) {
      byStatusMap[row.status] = {
        count: row._count.id,
        amountUsd: Number(row._sum.amountUsd ?? 0),
        amountLkr: Number(row._sum.amountLkr ?? 0),
      };
    }
    return {
      total: totalAgg._count.id,
      totalAmountUsd: Number(totalAgg._sum.amountUsd ?? 0),
      totalAmountLkr: Number(totalAgg._sum.amountLkr ?? 0),
      byStatus: byStatusMap,
    };
  }
}
