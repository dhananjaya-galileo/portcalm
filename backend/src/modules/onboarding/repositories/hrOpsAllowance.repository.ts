import { prisma } from "../../../lib/prisma";

export class HrOpsAllowanceRepository {
  /** Candidate fields needed to decide whether a rejection is allowed and who to notify. */
  async findCandidateForReview(candidateId: string) {
    return prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
      select: {
        id: true,
        fullName: true,
        divisionCode: true,
        subdivisionCode: true,
        allowances: { select: { id: true } },
        employees: { select: { id: true } },
      },
    });
  }

  async findOpenRejection(candidateId: string) {
    return prisma.onboardingAllowanceRejection.findFirst({
      where: { candidateId, closedAt: null },
      orderBy: { rejectedAt: "desc" },
    });
  }

  /** Open rejections for a set of candidates (null = all). */
  async findOpenRejections(candidateIds?: string[]) {
    return prisma.onboardingAllowanceRejection.findMany({
      where: { closedAt: null, ...(candidateIds ? { candidateId: { in: candidateIds } } : {}) },
      orderBy: { rejectedAt: "desc" },
    });
  }

  async createRejection(data: {
    candidateId: string;
    reason: string;
    rejectedBy: string;
    rejectedByRole: string;
  }) {
    return prisma.onboardingAllowanceRejection.create({ data });
  }

  /** Closes every open rejection of the candidate. Returns how many were closed. */
  async closeOpenRejections(candidateId: string, closedBy: string) {
    const result = await prisma.onboardingAllowanceRejection.updateMany({
      where: { candidateId, closedAt: null },
      data: { closedAt: new Date(), closedBy },
    });
    return result.count;
  }

  /** Candidates (id, name, division) for a list of ids, in the given division scope. */
  async findCandidatesInScope(candidateIds: string[], productCodes: string[] | null, lobCodes: string[] | null) {
    return prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        isDeleted: false,
        ...(productCodes ? { divisionCode: { in: productCodes } } : {}),
        ...(lobCodes ? { subdivisionCode: { in: lobCodes } } : {}),
      },
      select: { id: true, fullName: true, divisionCode: true, subdivisionCode: true },
    });
  }
}
