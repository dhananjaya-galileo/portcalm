import {
  Prisma,
  BillingPeriod,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";
import { toUTCDateOnly } from "../utils/rvpRemark.util";

// Period queries return only the period's own columns. Transactions are fetched
// separately via /billing/transactions — including them here loaded every
// transaction (and its full candidate) per period, which was very slow.
export class BillingPeriodRepository extends BaseRepository<BillingPeriod> {
  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingPeriod | null> {
    const client = getPrismaClient(tx);
    return client.billingPeriod.findUnique({
      where: { id },
    });
  }

  // Matched by calendar day, so a time stored on either date doesn't hide the period.
  // Oldest first, so callers that keep one period per date range always keep the same one.
  async findByDateRanges(ranges: { startDate: Date; endDate: Date }[]) {
    const onDay = (date: Date) => {
      const dayStart = toUTCDateOnly(date);
      return { gte: new Date(dayStart), lt: new Date(dayStart + 24 * 60 * 60 * 1000) };
    };
    return getPrismaClient().billingPeriod.findMany({
      where: { OR: ranges.map((r) => ({ startDate: onDay(r.startDate), endDate: onDay(r.endDate) })) },
      select: { id: true, startDate: true, endDate: true },
      orderBy: { createdAt: "asc" },
    });
  }

  async findAll(
    filters: {
      billingMonth?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
    } = {},
    pagination?: { skip: number; limit: number },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const where: Prisma.BillingPeriodWhereInput = {};
    const andFilters: Prisma.BillingPeriodWhereInput[] = [];

    // Filtered against startDate/endDate rather than the free-text billingMonth
    // column, since that column's format is not guaranteed (e.g. legacy rows
    // store "June 2026" instead of "2026-06") — see billingEngine.service.ts.
    if (filters.billingMonth) {
      const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(filters.billingMonth);
      if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]);
        const monthStart = new Date(Date.UTC(year, month - 1, 1));
        const monthEnd = new Date(Date.UTC(year, month, 1));
        andFilters.push({
          startDate: { lt: monthEnd },
          endDate: { gte: monthStart },
        });
      }
    }

    if (filters.startDate) {
      andFilters.push({ startDate: { gte: new Date(filters.startDate) } });
    }

    if (filters.endDate) {
      andFilters.push({ endDate: { lte: new Date(filters.endDate) } });
    }

    if (andFilters.length) {
      where.AND = andFilters;
    }

    if (filters.search) {
      where.OR = [
        { billingMonth: { contains: filters.search, mode: "insensitive" } },
        { id: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      client.billingPeriod.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...(pagination && { skip: pagination.skip, take: pagination.limit }),
      }),
      client.billingPeriod.count({ where }),
    ]);

    return { data, total };
  }

  async create(
    data: Prisma.BillingPeriodCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingPeriod> {
    const client = getPrismaClient(tx);
    return client.billingPeriod.create({
      data,
    });
  }

  async update(
    id: string,
    data: Prisma.BillingPeriodUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingPeriod> {
    const client = getPrismaClient(tx);
    return client.billingPeriod.update({
      where: { id },
      data,
    });
  }

  async delete(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingPeriod> {
    const client = getPrismaClient(tx);
    return client.billingPeriod.delete({
      where: { id },
    });
  }

  async exists(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);
    const count = await client.billingPeriod.count({ where: { id } });
    return count > 0;
  }
}
