import {
  CandidateCoolingPeriod,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient } from "../../../lib/prisma";

export class CandidateCoolingPeriodRepository extends BaseRepository<CandidateCoolingPeriod> {
  /* -------------------------------------------------------------------------- */
  /*                                CREATE                                      */
  /* -------------------------------------------------------------------------- */

  async create(
    data: Prisma.CandidateCoolingPeriodCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.create({ data });
  }

  /* -------------------------------------------------------------------------- */
  /*                                FIND                                        */
  /* -------------------------------------------------------------------------- */

  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod | null> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.findUnique({ where: { id } });
  }

  async findByCandidateId(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod[]> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.findMany({
      where: { candidateId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findActiveByCandidateIds(
    candidateIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod[]> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.findMany({
      where: {
        candidateId: { in: candidateIds },
        blockedUntil: { gt: new Date() },
      },
    });
  }

  async findActiveByEmail(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod | null> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.findFirst({
      where: {
        email,
        blockedUntil: { gt: new Date() },
      },
    });
  }

  async findActiveByPhone(
    phoneNumber: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod | null> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.findFirst({
      where: {
        phoneNumber,
        blockedUntil: { gt: new Date() },
      },
    });
  }

  async findActiveByNicOrPassport(
    nicOrPassport: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod | null> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.findFirst({
      where: {
        nicOrPassport,
        blockedUntil: { gt: new Date() },
      },
    });
  }

  async findAll(
    filters?: {
      candidateId?: string;
      email?: string;
      nicOrPassport?: string;
      activeOnly?: boolean;
      divisionCodes?: string[];
      subdivisionCodes?: string[];
    },
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod[]> {
    const client = getPrismaClient(tx);

    const where: Prisma.CandidateCoolingPeriodWhereInput = {
      ...(filters?.candidateId && { candidateId: filters.candidateId }),
      ...(filters?.email && { email: filters.email }),
      ...(filters?.nicOrPassport && { nicOrPassport: filters.nicOrPassport }),
      ...(filters?.activeOnly && { blockedUntil: { gt: new Date() } }),
      ...(filters?.divisionCodes?.length && {
        divisionCode: { in: filters.divisionCodes },
      }),
      ...(filters?.subdivisionCodes?.length && {
        subDivisonCode: { in: filters.subdivisionCodes },
      }),
    };

    return client.candidateCoolingPeriod.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
  }

  /* -------------------------------------------------------------------------- */
  /*                                UPDATE                                      */
  /* -------------------------------------------------------------------------- */

  async update(
    id: string,
    data: Prisma.CandidateCoolingPeriodUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.update({ where: { id }, data });
  }

  /* -------------------------------------------------------------------------- */
  /*                                DELETE                                      */
  /* -------------------------------------------------------------------------- */

  async delete(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateCoolingPeriod> {
    const client = getPrismaClient(tx);
    return client.candidateCoolingPeriod.delete({ where: { id } });
  }
}
