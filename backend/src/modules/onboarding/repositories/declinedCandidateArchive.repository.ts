import { Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";

/**
 * All Prisma access for the "candidate declined offer -> archive -> purge"
 * flow. See DeclinedCandidateArchiveService for the orchestration/business
 * logic — this class only talks to the database.
 */
export class DeclinedCandidateArchiveRepository {
  /** Full candidate + every relation, shaped to mirror the live schema for the archive snapshot. */
  async findCandidateForArchive(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidate.findUnique({
      where: { id: candidateId },
      include: {
        visaImmigration: {
          include: {
            previousPassports: true,
            previousResidenceVisas: true,
            documents: true,
            restampRequests: true,
          },
        },
        emergencyContacts: true,
        languageSkills: true,
        computerSkills: true,
        previousEmployments: true,
        educations: true,
        personalReferences: true,
        documents: true,
        allowances: true,
        variablePays: true,
        joiningConfirmation: true,
        pcecCoverLetterApproval: true,
        billingTransactions: true,
        candidateEvents: {
          include: {
            approval: true,
            restampRequests: true,
            leReapplyRequest: true,
            reOnboardingRequest: true,
          },
        },
        pcecRequestItems: true,
        rvRequestItems: true,
        dieRequestCandidates: true,
        leBatchItems: true,
        hcuBatchItems: true,
        rvBatchItems: true,
        coolingPeriods: true,
        employees: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, title: true } },
      },
    });
  }

  /**
   * OnboardingForm/ApprovalTransaction are correlated to the candidate only
   * by convention (OnboardingForm.id === Candidate.id) — there is no real FK,
   * so Prisma cascade never touches them. Fetched/deleted separately.
   */
  async findOnboardingWorkflow(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const [form, transactions] = await Promise.all([
      client.onboardingForm.findUnique({ where: { id: candidateId } }),
      client.approvalTransaction.findMany({
        where: { formId: candidateId },
        orderBy: { actedAt: "asc" },
      }),
    ]);
    return { form, transactions };
  }

  /** The candidate's portal login (User row, role CANDIDATE) — never includes passwordHash. */
  async findLoginAccount(email: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.user.findFirst({
      where: { email, role: "CANDIDATE" },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        isInvited: true,
        isAccepted: true,
        lastLoginAt: true,
        createdAt: true,
        onboardingDraft: {
          include: { documents: true },
        },
      },
    });
  }

  async createArchive(
    data: {
      candidateId: string;
      candidateEmail: string;
      candidateNicOrPassport: string;
      candidateFullName: string;
      candidateSnapshot: Prisma.InputJsonValue;
      declinedReason: string;
      declinedBy: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.declinedCandidateArchive.create({ data });
  }

  /**
   * CandidateEvent (and its children) require the candidate but have no
   * onDelete configured, so they block the Candidate delete unless removed
   * first. CandidateRestampRequest is deleted here too since it requires an
   * event and would otherwise block the CandidateVisaImmigration cascade.
   */
  async deleteCandidateEventTree(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const events = await client.candidateEvent.findMany({
      where: { candidateId },
      select: { id: true },
    });
    const eventIds = events.map((e) => e.id);
    if (eventIds.length === 0) return;

    await client.candidateApproval.deleteMany({
      where: { eventId: { in: eventIds } },
    });
    await client.candidateRestampRequest.deleteMany({
      where: { eventId: { in: eventIds } },
    });
    await client.candidateLeReapplyRequest.deleteMany({
      where: { eventId: { in: eventIds } },
    });
    await client.candidateReOnboardingRequest.deleteMany({
      where: { eventId: { in: eventIds } },
    });
    await client.candidateEvent.deleteMany({ where: { id: { in: eventIds } } });
  }

  async deleteOnboardingWorkflow(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    await client.approvalTransaction.deleteMany({
      where: { formId: candidateId },
    });
    await client.onboardingForm.deleteMany({ where: { id: candidateId } });
  }

  /** PasswordResetToken has no onDelete configured — blocks the User delete unless cleared first. */
  async deletePasswordResetTokens(
    userId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    await client.passwordResetToken.deleteMany({ where: { userId } });
  }

  async deleteLoginAccount(userId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    await client.user.deleteMany({ where: { id: userId } });
  }

  async deleteCandidate(candidateId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    await client.candidate.delete({ where: { id: candidateId } });
  }

  /* -------------------------------------------------------------------------- */
  /*                                READ (listing)                              */
  /* -------------------------------------------------------------------------- */

  async findManyPaginated(params: {
    page: number;
    limit: number;
    search?: string;
  }) {
    const where: Prisma.DeclinedCandidateArchiveWhereInput = params.search
      ? {
          OR: [
            { candidateFullName: { contains: params.search, mode: "insensitive" } },
            { candidateEmail: { contains: params.search, mode: "insensitive" } },
            { candidateNicOrPassport: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {};

    const [records, total] = await Promise.all([
      prisma.declinedCandidateArchive.findMany({
        where,
        select: {
          id: true,
          candidateId: true,
          candidateEmail: true,
          candidateNicOrPassport: true,
          candidateFullName: true,
          declinedReason: true,
          declinedBy: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.declinedCandidateArchive.count({ where }),
    ]);

    return { records, total };
  }

  async findById(id: string) {
    return prisma.declinedCandidateArchive.findUnique({ where: { id } });
  }
}
