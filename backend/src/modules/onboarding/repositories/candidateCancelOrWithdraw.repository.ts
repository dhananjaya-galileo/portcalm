import {
  CandidateType,
  CancelOrWithdrawRequestStatus,
  CancelOrWithdrawType,
  OnboardingStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";

export class CandidateCancelOrWithdrawRepository {
  findPendingByFormId(formId: string) {
    return prisma.candidateCancelOrWithdrawRequest.findFirst({
      where: { formId, status: CancelOrWithdrawRequestStatus.PENDING },
    });
  }

  createRequest(
    formId: string,
    requestedBy: string,
    reason: string,
    type: CancelOrWithdrawType,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateCancelOrWithdrawRequest.create({
      data: { formId, requestedBy, reason, type },
    });
  }

  findForAction(id: string) {
    return prisma.candidateCancelOrWithdrawRequest.findUnique({
      where: { id },
      include: {
        form: true,
        requestedByUser: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            userRoles: {
              select: {
                role: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  approve(id: string, decidedBy: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.candidateCancelOrWithdrawRequest.update({
      where: { id },
      data: {
        status: CancelOrWithdrawRequestStatus.APPROVED,
        decidedBy,
        decidedAt: new Date(),
      },
    });
  }

  /** Division Head approves step 1 of Division ER reopen request, forwarding to Visa/Onboarding Head. */
  approveByDivisionHead(
    id: string,
    decidedBy: string,
    comment?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    const dhComment = comment
      ? `[DH_APPROVED] ${comment.trim()}`
      : "[DH_APPROVED]";
    return client.candidateCancelOrWithdrawRequest.update({
      where: { id },
      data: {
        comment: dhComment,
        decidedBy,
        decidedAt: new Date(),
      },
    });
  }

  reject(
    id: string,
    decidedBy: string,
    comment?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.candidateCancelOrWithdrawRequest.update({
      where: { id },
      data: {
        status: CancelOrWithdrawRequestStatus.REJECTED,
        decidedBy,
        decidedAt: new Date(),
        comment,
      },
    });
  }

  /** Division Head: pending requests raised by Division ER / HRBP in their division. */
  async getPendingForDivisions(
    productCodes: string[],
    lobCodes: string[],
    params: { page: number; limit: number; category?: "REOPEN" | "CANCEL_WITHDRAW" },
  ) {
    // No division scope at all → no visibility, not "see everything".
    if (productCodes.length === 0) {
      return { requests: [], totalCount: 0 };
    }

    const candidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        divisionCode: { in: productCodes },
        ...(lobCodes.length
          ? {
            OR: [
              { subdivisionCode: { in: lobCodes } },
              { subdivisionCode: null },
            ],
          }
          : {}),
      },
      select: { id: true },
    });

    if (candidates.length === 0) {
      return { requests: [], totalCount: 0 };
    }

    const candidateIds = candidates.map((c) => c.id);

    const categoryFilter: Prisma.CandidateCancelOrWithdrawRequestWhereInput =
      params.category === "REOPEN"
        ? { reason: { startsWith: "[REOPEN]" } }
        : params.category === "CANCEL_WITHDRAW"
          ? { reason: { not: { startsWith: "[REOPEN]" } } }
          : {};

    const where: Prisma.CandidateCancelOrWithdrawRequestWhereInput = {
      status: CancelOrWithdrawRequestStatus.PENDING,
      formId: { in: candidateIds },
      ...categoryFilter,
      OR: [
        // 1. Regular cancel/withdraw requests (form not cancelled)
        {
          form: {
            status: { not: OnboardingStatus.CANCELLED },
          },
          reason: {
            not: { startsWith: "[REOPEN]" },
          },
        },
        // 2. Reopen requests from Division ER awaiting Division Head approval
        {
          reason: {
            startsWith: "[REOPEN]",
          },
          OR: [
            { comment: null },
            { comment: { not: { contains: "[DH_APPROVED]" } } },
          ],
        },
      ],
      requestedByUser: {
        AND: [
          {
            OR: [
              {
                userRoles: {
                  some: {
                    role: {
                      name: { in: [Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD] },
                    },
                  },
                },
              },
              {
                role: { in: [Role.DIVISION_ER, Role.HRBP, Role.HRBP_HEAD] },
              },
            ],
          },
          {
            OR: [
              {
                userDivisionScopes: {
                  some: {
                    division: {
                      productCode: { in: productCodes },
                    },
                  },
                },
              },
              {
                divisionErSubDivisions: {
                  some: {
                    division: {
                      productCode: { in: productCodes },
                    },
                  },
                },
              },
              {
                hrbpSubDivisions: {
                  some: {
                    division: {
                      productCode: { in: productCodes },
                    },
                  },
                },
              },
              {
                hrbpHeadSubDivisions: {
                  some: {
                    division: {
                      productCode: { in: productCodes },
                    },
                  },
                },
              },
            ],
          },
        ],
      },
    };

    const { page, limit } = params;
    const [requests, totalCount] = await prisma.$transaction([
      prisma.candidateCancelOrWithdrawRequest.findMany({
        where,
        include: {
          form: { select: { id: true, candidateName: true, status: true } },
          requestedByUser: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidateCancelOrWithdrawRequest.count({ where }),
    ]);

    return { requests, totalCount };
  }

  /** Visa Head: pending requests for EXPAT candidates (Division Head cancel/withdraw + Division ER/Head reopen). */
  async getPendingForVisaHead(params: { page: number; limit: number; category?: "REOPEN" | "CANCEL_WITHDRAW" }) {
    const categoryFilter: Prisma.CandidateCancelOrWithdrawRequestWhereInput =
      params.category === "REOPEN"
        ? { reason: { startsWith: "[REOPEN]" } }
        : params.category === "CANCEL_WITHDRAW"
          ? { reason: { not: { startsWith: "[REOPEN]" } } }
          : {};

    const where: Prisma.CandidateCancelOrWithdrawRequestWhereInput = {
      status: CancelOrWithdrawRequestStatus.PENDING,
      ...categoryFilter,
      form: {
        candidateType: CandidateType.EXPAT,
      },
      OR: [
        {
          form: { status: { not: OnboardingStatus.CANCELLED } },
          reason: { not: { startsWith: "[REOPEN]" } },
          requestedByUser: {
            userRoles: {
              some: {
                role: {
                  name: Role.DIVISION_HEAD,
                },
              },
            },
          },
        },
        // 2. Reopen requested directly by Division Head
        {
          OR: [
            { form: { status: OnboardingStatus.CANCELLED } },
            { reason: { startsWith: "[REOPEN]" } },
          ],
          requestedByUser: {
            OR: [
              {
                userRoles: {
                  some: {
                    role: {
                      name: Role.DIVISION_HEAD,
                    },
                  },
                },
              },
              { role: Role.DIVISION_HEAD },
            ],
          },
        },
        // 3. Reopen requested by Division ER that has been approved by Division Head
        {
          OR: [
            { form: { status: OnboardingStatus.CANCELLED } },
            { reason: { startsWith: "[REOPEN]" } },
          ],
          comment: { contains: "[DH_APPROVED]" },
        },
      ],
    };

    const { page, limit } = params;
    const [requests, totalCount] = await prisma.$transaction([
      prisma.candidateCancelOrWithdrawRequest.findMany({
        where,
        include: {
          form: { select: { id: true, candidateName: true, status: true } },
          requestedByUser: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidateCancelOrWithdrawRequest.count({ where }),
    ]);

    return { requests, totalCount };
  }

  /** Onboarding Head / Approver: pending requests for LOCAL candidates (Division Head cancel/withdraw + Division ER/Head reopen). */
  async getPendingForOnboardingHead(params: { page: number; limit: number; category?: "REOPEN" | "CANCEL_WITHDRAW" }) {
    const categoryFilter: Prisma.CandidateCancelOrWithdrawRequestWhereInput =
      params.category === "REOPEN"
        ? { reason: { startsWith: "[REOPEN]" } }
        : params.category === "CANCEL_WITHDRAW"
          ? { reason: { not: { startsWith: "[REOPEN]" } } }
          : {};

    const where: Prisma.CandidateCancelOrWithdrawRequestWhereInput = {
      status: CancelOrWithdrawRequestStatus.PENDING,
      ...categoryFilter,
      form: {
        candidateType: CandidateType.LOCAL,
      },
      OR: [
        {
          form: { status: { not: OnboardingStatus.CANCELLED } },
          reason: { not: { startsWith: "[REOPEN]" } },
          requestedByUser: {
            userRoles: {
              some: {
                role: {
                  name: Role.DIVISION_HEAD,
                },
              },
            },
          },
        },
        // 2. Reopen requested directly by Division Head
        {
          OR: [
            { form: { status: OnboardingStatus.CANCELLED } },
            { reason: { startsWith: "[REOPEN]" } },
          ],
          requestedByUser: {
            OR: [
              {
                userRoles: {
                  some: {
                    role: {
                      name: Role.DIVISION_HEAD,
                    },
                  },
                },
              },
              { role: Role.DIVISION_HEAD },
            ],
          },
        },
        // 3. Reopen requested by Division ER that has been approved by Division Head
        {
          OR: [
            { form: { status: OnboardingStatus.CANCELLED } },
            { reason: { startsWith: "[REOPEN]" } },
          ],
          comment: { contains: "[DH_APPROVED]" },
        },
      ],
    };

    const { page, limit } = params;
    const [requests, totalCount] = await prisma.$transaction([
      prisma.candidateCancelOrWithdrawRequest.findMany({
        where,
        include: {
          form: { select: { id: true, candidateName: true, status: true } },
          requestedByUser: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidateCancelOrWithdrawRequest.count({ where }),
    ]);

    return { requests, totalCount };
  }

  /** Super Admin: all pending requests. */
  async getPendingForSuperAdmin(params: { page: number; limit: number; category?: "REOPEN" | "CANCEL_WITHDRAW" }) {
    const categoryFilter: Prisma.CandidateCancelOrWithdrawRequestWhereInput =
      params.category === "REOPEN"
        ? { reason: { startsWith: "[REOPEN]" } }
        : params.category === "CANCEL_WITHDRAW"
          ? { reason: { not: { startsWith: "[REOPEN]" } } }
          : {};

    const where: Prisma.CandidateCancelOrWithdrawRequestWhereInput = {
      status: CancelOrWithdrawRequestStatus.PENDING,
      ...categoryFilter,
    };

    const { page, limit } = params;
    const [requests, totalCount] = await prisma.$transaction([
      prisma.candidateCancelOrWithdrawRequest.findMany({
        where,
        include: {
          form: { select: { id: true, candidateName: true, status: true } },
          requestedByUser: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.candidateCancelOrWithdrawRequest.count({ where }),
    ]);

    return { requests, totalCount };
  }
}
