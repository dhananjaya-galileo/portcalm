import {
  Prisma,
  PettyCashReceipt,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class PettyCashReceiptRepository extends BaseRepository<PettyCashReceipt> {
  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCashReceipt | null> {
    const client = getPrismaClient(tx);
    return client.pettyCashReceipt.findUnique({
      where: { id },
    });
  }

  async findByPettyCashId(
    pettyCashId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCashReceipt[]> {
    const client = getPrismaClient(tx);
    return client.pettyCashReceipt.findMany({
      where: { pettyCashId },
      orderBy: { uploadedAt: "desc" },
    });
  }

  async create(
    data: Prisma.PettyCashReceiptCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCashReceipt> {
    const client = getPrismaClient(tx);
    return client.pettyCashReceipt.create({ data });
  }

  async createMany(
    data: Prisma.PettyCashReceiptCreateManyInput[],
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.BatchPayload> {
    const client = getPrismaClient(tx);
    return client.pettyCashReceipt.createMany({ data });
  }

  async delete(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PettyCashReceipt> {
    const client = getPrismaClient(tx);
    return client.pettyCashReceipt.delete({ where: { id } });
  }

  async deleteByPettyCashId(
    pettyCashId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.BatchPayload> {
    const client = getPrismaClient(tx);
    return client.pettyCashReceipt.deleteMany({ where: { pettyCashId } });
  }
}
