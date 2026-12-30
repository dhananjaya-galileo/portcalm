import { CandidateLeHistory, Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseRepository } from "../../../core/BaseRepository";
import { getPrismaClient } from "../../../lib/prisma";

export class CandidateLeHistoryRepository extends BaseRepository<CandidateLeHistory> {
  async create(
    data: Prisma.CandidateLeHistoryCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<CandidateLeHistory> {
    const client = getPrismaClient(tx);
    return client.candidateLeHistory.create({ data });
  }

  async findCandidateWithLeHistories(candidateId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidate.findFirst({
      where: { id: candidateId, isDeleted: false },
      select: {
        id: true,
        fullName: true,
        employees: { select: { id: true } },
        visaImmigration: {
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            passportNumber: true,
            landingEndorsementType: true,
            landingEndorsementIssuedDate: true,
            leHistories: { select: { id: true, leIssueDate: true } },
          },
        },
      },
    });
  }

  async updateVisaFields(
    visaImmigrationId: string,
    fields: Record<string, unknown>,
    tx?: Prisma.TransactionClient,
  ) {
    if (Object.keys(fields).length === 0) return;
    const client = getPrismaClient(tx);
    const data = Object.fromEntries(
      Object.entries(fields).map(([field, value]) => [
        field,
        field.endsWith("Date") && value ? new Date(value as string) : value,
      ]),
    );
    await client.candidateVisaImmigration.update({ where: { id: visaImmigrationId }, data });
  }

  async applyChanges(
    candidateId: string,
    visaImmigrationId: string,
    changes: {
      add: string[];
      update: { id: string; leIssueDate: string }[];
      remove: string[];
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const scope = { candidateId, visaImmigrationId };
    if (changes.remove.length) {
      await client.candidateLeHistory.deleteMany({
        where: { ...scope, id: { in: changes.remove } },
      });
    }
    for (const { id, leIssueDate } of changes.update) {
      await client.candidateLeHistory.updateMany({
        where: { ...scope, id },
        data: { leIssueDate: new Date(leIssueDate) },
      });
    }
    if (changes.add.length) {
      await client.candidateLeHistory.createMany({
        data: changes.add.map((leIssueDate) => ({ ...scope, leIssueDate: new Date(leIssueDate) })),
      });
    }
  }
}
