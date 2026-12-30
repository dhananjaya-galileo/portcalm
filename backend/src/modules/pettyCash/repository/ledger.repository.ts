import {
  Prisma,
  Ledger,
  LedgerTransactionType,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class LedgerRepository extends BaseRepository<Ledger> {
  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Ledger | null> {
    const client = getPrismaClient(tx);
    return client.ledger.findUnique({
      where: { id },
    });
  }

  async findByPettyCashId(
    pettyCashId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Ledger[]> {
    const client = getPrismaClient(tx);
    return client.ledger.findMany({
      where: { pettyCashId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findByWorkOrderId(
    workOrderId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Ledger[]> {
    const client = getPrismaClient(tx);
    return client.ledger.findMany({
      where: { workOrderId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findByTransactionType(
    transactionType: LedgerTransactionType,
    tx?: Prisma.TransactionClient,
  ): Promise<Ledger[]> {
    const client = getPrismaClient(tx);
    return client.ledger.findMany({
      where: { transactionType },
      orderBy: { createdAt: "desc" },
    });
  }

  async findAll(
    filters: {
      transactionType?: LedgerTransactionType;
      workOrderId?: string;
      pettyCashId?: string;
      fromDate?: Date;
      toDate?: Date;
    } = {},
    pagination?: { skip: number; limit: number },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const where: Prisma.LedgerWhereInput = {};

    if (filters.transactionType) {
      where.transactionType = filters.transactionType;
    }
    if (filters.workOrderId) {
      where.workOrderId = filters.workOrderId;
    }
    if (filters.pettyCashId) {
      where.pettyCashId = filters.pettyCashId;
    }
    if (filters.fromDate || filters.toDate) {
      where.createdAt = {};
      if (filters.fromDate) where.createdAt.gte = filters.fromDate;
      if (filters.toDate) where.createdAt.lte = filters.toDate;
    }

    const [data, total] = await Promise.all([
      client.ledger.findMany({
        where,
        include: { pettyCash: { include: { fxRate: true } } },
        orderBy: { createdAt: "desc" },
        ...(pagination && { skip: pagination.skip, take: pagination.limit }),
      }),
      client.ledger.count({ where }),
    ]);

    return { data, total };
  }

  async create(
    data: Prisma.LedgerCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<Ledger> {
    const client = getPrismaClient(tx);
    return client.ledger.create({ data });
  }

  async getLatestEntry(
    tx?: Prisma.TransactionClient,
  ): Promise<Ledger | null> {
    const client = getPrismaClient(tx);
    return client.ledger.findFirst({
      orderBy: { createdAt: "desc" },
    });
  }

  async getRunningBalance(
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.Decimal> {
    const client = getPrismaClient(tx);
    const latest = await client.ledger.findFirst({
      orderBy: { createdAt: "desc" },
      select: { runningBalance: true },
    });
    return latest?.runningBalance ?? new Prisma.Decimal(0);
  }

  async getSummary(tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    const agg = await client.ledger.aggregate({
      _sum: { credit: true, debit: true },
    });
    const totalCredited = agg._sum.credit ?? new Prisma.Decimal(0);
    const totalDebited = agg._sum.debit ?? new Prisma.Decimal(0);
    const netBalance = new Prisma.Decimal(totalCredited).sub(new Prisma.Decimal(totalDebited));
    return { totalCredited, totalDebited, netBalance };
  }

  async getReturnedAmount(
    pettyCashId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ entries: Ledger[]; totalReturned: Prisma.Decimal }> {
    const client = getPrismaClient(tx);
    const entries = await client.ledger.findMany({
      where: {
        pettyCashId,
        transactionType: "ADJUSTMENT",
        credit: { gt: 0 },
      },
      orderBy: { createdAt: "desc" },
    });

    const totalReturned = entries.reduce(
      (sum, e) => sum.add(e.credit),
      new Prisma.Decimal(0),
    );

    return { entries, totalReturned };
  }
}
