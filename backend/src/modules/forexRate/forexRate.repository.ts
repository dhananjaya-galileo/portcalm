import { FxRate, Prisma } from "../../../prisma/generated/prisma/client";
import { prisma } from "../../lib/prisma";

export type FxRateType = "GENERAL" | "HCU";

export class ForexRateRepository {
  async create(data: Prisma.FxRateCreateInput): Promise<FxRate> {
    return prisma.fxRate.create({ data });
  }

  async findById(id: string): Promise<FxRate | null> {
    return prisma.fxRate.findUnique({ where: { id } });
  }

  async findByDate(date: Date, type: FxRateType = "GENERAL"): Promise<FxRate | null> {
    return prisma.fxRate.findUnique({ where: { date_type: { date, type: type as any } } });
  }

  async findLatest(type: FxRateType = "GENERAL"): Promise<FxRate | null> {
    return prisma.fxRate.findFirst({
      where: { type: type as any },
      orderBy: { date: "desc" },
    });
  }

  async findAll(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.FxRateWhereInput;
    orderBy?: Prisma.FxRateOrderByWithRelationInput;
  }): Promise<FxRate[]> {
    return prisma.fxRate.findMany({
      skip: params?.skip,
      take: params?.take,
      where: params?.where,
      orderBy: params?.orderBy ?? { date: "desc" },
    });
  }

  async count(where?: Prisma.FxRateWhereInput): Promise<number> {
    return prisma.fxRate.count({ where });
  }

  async update(id: string, data: Prisma.FxRateUpdateInput): Promise<FxRate> {
    return prisma.fxRate.update({ where: { id }, data });
  }

  async delete(id: string): Promise<FxRate> {
    return prisma.fxRate.delete({ where: { id } });
  }

  async findByDateRange(startDate: Date, endDate: Date): Promise<FxRate[]> {
    return prisma.fxRate.findMany({
      where: {
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: { date: "desc" },
    });
  }

  async createInTransaction(
    tx: Prisma.TransactionClient,
    data: Prisma.FxRateCreateInput,
  ): Promise<FxRate> {
    return tx.fxRate.create({ data });
  }

  async updateInTransaction(
    tx: Prisma.TransactionClient,
    id: string,
    data: Prisma.FxRateUpdateInput,
  ): Promise<FxRate> {
    return tx.fxRate.update({ where: { id }, data });
  }
}
