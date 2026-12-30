import { LeReapplyHistory, Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class LeReapplyHistoryRepository extends BaseRepository<LeReapplyHistory> {
  async create(
    data: Prisma.LeReapplyHistoryCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<LeReapplyHistory> {
    const client = getPrismaClient(tx);
    return client.leReapplyHistory.create({ data });
  }

  async findByDivision(
    divisionId: string,
    opts: {
      subdivisionId?: string;
      page: number;
      limit: number;
    },
  ): Promise<{ records: LeReapplyHistory[]; totalCount: number }> {
    const where: Prisma.LeReapplyHistoryWhereInput = { divisionId };
    if (opts.subdivisionId) where.subdivisionId = opts.subdivisionId;

    const skip = (opts.page - 1) * opts.limit;

    const [records, totalCount] = await prisma.$transaction([
      prisma.leReapplyHistory.findMany({
        where,
        orderBy: { reapplyDate: "desc" },
        skip,
        take: opts.limit,
      }),
      prisma.leReapplyHistory.count({ where }),
    ]);

    return { records, totalCount };
  }
}
