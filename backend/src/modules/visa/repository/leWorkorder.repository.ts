import { prisma } from "../../../lib/prisma";
import { CandidateScope, LeBatchPurpose, LeBatchType, LEWorkOrderStatus, Prisma } from "../../../../prisma/generated/prisma/client";
import { withAdvisoryLock } from "../../../utils/advisoryLock";

export type LeBatchesFilter = {
  page?: number;
  limit?: number;
  status?: "OPEN" | "CLOSED" | "all";
  candidateScope?: CandidateScope;
  purpose?: LeBatchPurpose;
  batchType?: LeBatchType;
  search?: string;
  /** Only these batches (the records behind a dashboard stat card). */
  ids?: string[];
};

export class LeWorkOrderRepository {
  /**
   * Serializes find-or-create-batch sequences for the same division/subdivision/scope/day.
   * Without this, concurrent callers (bulk approvals, reapply, restamping all funnel into
   * the same batch) can each see "no open batch" at once and mint their own, producing a
   * string of single-item batches once the previous batch fills up.
   */
  async withBatchLock<T>(lockKey: string, fn: (tx: any) => Promise<T>): Promise<T> {
    return withAdvisoryLock(lockKey, fn);
  }

  async findOpenWorkOrder(divisionId: string, subDivisionId: string | null, tx: any = prisma) {
    return tx.leWorkOrder.findFirst({
      where: {
        divisionId,
        subDivisionId,
        status: "OPEN",
      },
    });
  }

  async createWorkOrder(
    data: {
      divisionId: string;
      subDivisionId: string | null;
      date: Date;
      description?: string;
    },
    tx: any = prisma,
  ) {
    return tx.leWorkOrder.create({
      data: {
        divisionId: data.divisionId,
        subDivisionId: data.subDivisionId,
        date: data.date,
        description: data.description,
        status: LEWorkOrderStatus.OPEN,
      },
    });
  }

  async closeWorkOrder(workOrderId: string) {
    return prisma.leWorkOrder.update({
      where: { id: workOrderId },
      data: { status: "CLOSED" },
    });
  }

  async findOpenBatchForSubDivision(
    divisionId: string,
    candidateScope: CandidateScope,
    batchType: LeBatchType = LeBatchType.CANDIDATE,
    purpose: LeBatchPurpose = LeBatchPurpose.ONBOARDING,
    subDivisionId?: string,
    tx: any = prisma,
    maxSize: number = Infinity,
    nationality?: string | null,
  ) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // findFirst+orderBy would keep returning the oldest OPEN batch forever, even once it's
    // full (nothing flips status to CLOSED when it hits maxSize) — stranding every batch
    // created after it at 1 item. Scan open batches oldest-first and skip full ones instead.
    const batches = await tx.leBatch.findMany({
      where: {
        divisionId,
        subDivisionId: subDivisionId ?? undefined,
        status: "OPEN",
        candidateScope,
        batchType,
        purpose,
        batchDate: { gte: today, lt: tomorrow },
      },
      include: {
        _count: { select: { items: true } },
        items: {
          select: {
            candidate: {
              select: {
                nationality: true,
                entryType: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    if (nationality) {
      return (
        batches.find(
          (b: any) =>
            b._count.items < maxSize &&
            (b.items.length === 0 ||
              b.items.every(
                (it: any) =>
                  it.candidate?.nationality?.toLowerCase() ===
                  nationality.toLowerCase(),
              )),
        ) ?? null
      );
    }

    return (
      batches.find(
        (b: any) =>
          b._count.items < maxSize &&
          (b.items.length === 0 ||
            b.items.every(
              (it: any) => it.candidate?.entryType !== "ENTRY_VISA",
            )),
      ) ?? null
    );
  }

  async createBatch(
    data: {
      divisionId: string;
      subDivisionId?: string;
      leWorkOrderId: string;
      batchNo: string;
      batchDate: Date;
      createdBy: string;
      candidateScope?: CandidateScope;
      batchType?: LeBatchType;
      purpose?: LeBatchPurpose;
    },
    tx: any = prisma,
  ) {
    return tx.leBatch.create({
      data: {
        divisionId: data.divisionId,
        subDivisionId: data.subDivisionId,
        leWorkOrderId: data.leWorkOrderId,
        batchNo: data.batchNo,
        batchDate: data.batchDate,
        status: "OPEN",
        createdBy: data.createdBy,
        candidateScope: data.candidateScope ?? CandidateScope.ALL_NON_POEA,
        batchType: data.batchType ?? LeBatchType.CANDIDATE,
        purpose: data.purpose ?? LeBatchPurpose.ONBOARDING,
      },
    });
  }

  async addCandidateToBatch(
    data: {
      batchId: string;
      candidateId: string;
      amount: number;
      glCode: string;
    },
    tx: any = prisma,
  ) {
    return tx.leBatchItem.create({
      data: {
        batchId: data.batchId,
        candidateId: data.candidateId,
        amount: data.amount,
        glCode: data.glCode,
      },
    });
  }

  async addEmployeeToBatch(
    data: {
      batchId: string;
      employeeId: string;
      candidateId?: string;
      amount: number;
      glCode: string;
    },
    tx: any = prisma,
  ) {
    return tx.leBatchItem.create({
      data: {
        batchId: data.batchId,
        employeeId: data.employeeId,
        candidateId: data.candidateId ?? null,
        amount: data.amount,
        glCode: data.glCode,
      },
    });
  }

  async getLastBatch(tx: any = prisma) {
    return tx.leBatch.findFirst({
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async closeBatch(batchId: string) {
    return prisma.leBatch.update({
      where: { id: batchId },
      data: { status: "CLOSED" },
    });
  }

  async getBatches(params?: LeBatchesFilter) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.max(1, Math.min(100, params?.limit ?? 50));
    const skip = (page - 1) * limit;
    const status = params?.status ?? "all";

    const where: Record<string, unknown> = {};
    if (status !== "all") where.status = status;
    if (params?.candidateScope) where.candidateScope = params.candidateScope;
    if (params?.purpose) where.purpose = params.purpose;
    if (params?.batchType) where.batchType = params.batchType;
    if (params?.search) where.batchNo = { contains: params.search, mode: "insensitive" };
    if (params?.ids) where.id = { in: params.ids };

    const [rawBatches, totalCount] = await Promise.all([
      prisma.leBatch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              items: {
                where: {
                  OR: [
                    { candidate: { isDeleted: false } },
                    { candidateId: null, employee: { isDeleted: false } },
                  ],
                },
              },
            },
          },
          division: true,
          subDivision: { select: { id: true, lobCode: true, lobName: true } },
        },
      }),
      prisma.leBatch.count({ where }),
    ]);

    const batches = await Promise.all(
      rawBatches.map(async (batch) => {
        if (batch.purpose !== LeBatchPurpose.LE_REAPPLY) {
          return { ...batch, hasVisaProcessContracts: false, isVisaProcessContractSigned: false, hasRecommendationLetters: false };
        }
        const total = batch._count.items;
        if (total === 0) {
          return { ...batch, hasVisaProcessContracts: false, isVisaProcessContractSigned: false, hasRecommendationLetters: false };
        }
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const batchCandidateFilter = {
          candidate: {
            leBatchItems: { some: { batchId: batch.id } },
            isDeleted: false,
          },
        };
        const [contractCount, approvedContractCount, recommendationCount] = await Promise.all([
          prisma.candidateDocument.count({
            where: {
              ...batchCandidateFilter,
              documentType: "VISA-PROC-CON",
              uploadedAt: { gte: thirtyDaysAgo },
            },
          }),
          prisma.candidateDocument.count({
            where: {
              ...batchCandidateFilter,
              documentType: "VISA-PROC-CON",
              uploadedAt: { gte: thirtyDaysAgo },
              isApproved: true,
            },
          }),
          prisma.candidateDocument.count({
            where: {
              ...batchCandidateFilter,
              documentType: "RECOM-LETTER",
              uploadedAt: { gte: thirtyDaysAgo },
            },
          }),
        ]);
        return {
          ...batch,
          hasVisaProcessContracts: contractCount >= total,
          isVisaProcessContractSigned: contractCount >= total && approvedContractCount >= total,
          hasRecommendationLetters: recommendationCount >= total,
        };
      }),
    );

    return { batches, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  async getLeBatchCandidates(
    batchId: string,
    page: number,
    limit: number,
    search?: string,
    entryTypeFilter?: string
  ) {
    const skip = (page - 1) * limit;
    const searchTrim = search?.trim().toLowerCase();
    const baseWhere: { batchId: string; candidate?: object } = { batchId };
    const candidateConditions: Record<string, unknown> = {};
    if (searchTrim) {
      candidateConditions.OR = [
        { fullName: { contains: searchTrim, mode: "insensitive" as const } },
        { employeeId: { contains: searchTrim, mode: "insensitive" as const } },
        { email: { contains: searchTrim, mode: "insensitive" as const } },
        { nicOrPassport: { contains: searchTrim, mode: "insensitive" as const } },
      ];
    }
    if (entryTypeFilter && entryTypeFilter !== "all") {
      candidateConditions.entryType = entryTypeFilter;
    }
    if (Object.keys(candidateConditions).length > 0) {
      baseWhere.candidate = candidateConditions;
    }
    const where = { ...baseWhere, candidate: { isDeleted: false } };

    const [items, totalCount] = await Promise.all([
      prisma.leBatchItem.findMany({
        where,
        skip,
        take: limit,
        include: {
          candidate: {
            select: {
              id: true,
              employeeId: true,
              fullName: true,
              nameWithInitials: true,
              nicOrPassport: true,
              nationality: true,
              contactNumber: true,
              email: true,
              entryType: true,
              contractEndDate: true,
              pcecReferenceNumber: true,
              poeaClearanceDate: true,
              designation: {
                select: { title: true },
              },
              documents: {
                where: { documentType: "POEA-APPROVED" },
                select: { id: true },
                take: 1,
              },
              visaImmigration: {
                where: {
                  relationWithCandidate: {
                    not: 'SELF'
                  }
                },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  isPassportCollected: true,
                  isPassportHandOvered: true,
                },
              }
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.leBatchItem.count({ where }),
    ]);

    return { items, totalCount };
  }

  async getLeBatchDependants(batchId: string, page: number, limit: number, search?: string) {
    const skip = (page - 1) * limit;
    const where: Record<string, unknown> = {
      employee: {
        leBatchItems: { some: { batchId } },
        isDeleted: false,
      },
      relationWithCandidate: { not: "SELF" },
    };
    if (search?.trim()) {
      where.passportFullName = { contains: search.trim(), mode: "insensitive" };
    }

    const [items, totalCount] = await Promise.all([
      prisma.employeeVisaImmigration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "asc" },
        include: {
          employee: {
            select: {
              id: true,
              employeeId: true,
              fullName: true,
              nicOrPassport: true,
              designation: { select: { title: true } },
            },
          },
        },
      }),
      prisma.employeeVisaImmigration.count({ where }),
    ]);

    return { items, totalCount };
  }

  async findBatchByCandidateId(candidateId: string) {
    const batchItem = await prisma.leBatchItem.findFirst({
      where: { candidateId, batch: { batchType: { not: "DEPENDANT" } } },
      include: {
        batch: {
          include: { pettyCash: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return batchItem?.batch ?? null;
  }

  /** The latest LE petty-cash status per candidate (own batches, not
   *  dependants'), for the given candidates — picked with a single
   *  DISTINCT ON query so Postgres does the "latest per candidate" work
   *  directly, with no intermediate row set materialized in Node. Used to
   *  batch-compute onboarding timeline stages for list-page stage filters. */
  async findLatestBatchItemsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.$queryRaw<
      Array<{ candidateId: string; pettyCashStatus: string | null; pettyCashIssuedAt: Date | null }>
    >(Prisma.sql`
      SELECT DISTINCT ON (li."candidateId")
        li."candidateId" AS "candidateId",
        pc."status" AS "pettyCashStatus",
        pc."issuedAt" AS "pettyCashIssuedAt"
      FROM "LeBatchItem" li
      JOIN "LeBatch" lb ON lb."id" = li."batchId"
      LEFT JOIN "PettyCash" pc ON pc."id" = lb."pettyCashId"
      WHERE li."candidateId" IN (${Prisma.join(candidateIds)})
        AND lb."batchType" != 'DEPENDANT'
      ORDER BY li."candidateId", li."createdAt" DESC
    `);
  }

  async countBatchCandidatesWithPaymentSlip(batchId: string) {
    const [total, withSlip] = await Promise.all([
      prisma.leBatchItem.count({ where: { batchId, candidate: { isDeleted: false } } }),
      prisma.leBatchItem.count({
        where: {
          batchId,
          candidate: {
            documents: {
              some: { documentType: "LE-PAYMENT-SLIP", visaImmigrationId: null },
            },
            isDeleted: false
          },
        },
      }),
    ]);
    return { total, withSlip };
  }

  async getLeBatchWithItems(batchId: string) {
    return prisma.leBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { candidate: { isDeleted: false } },
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                nicOrPassport: true,
                gender: true,
                basicSalary: true,
                designation: { select: { title: true } },
              },
            },
          },
        },
      },
    });
  }

  async updateJobOrderKey(batchId: string, jobOrderKey: string) {
    return prisma.leBatch.update({
      where: { id: batchId },
      data: { jobOrderKey },
    });
  }

  async updateVisaGuaranteeLetterKey(batchId: string, visaGuaranteeLetterKey: string) {
    return prisma.leBatch.update({
      where: { id: batchId },
      data: { visaGuaranteeLetterKey },
    });
  }

  async markVisaGuaranteeSigned(batchId: string) {
    return prisma.leBatch.update({
      where: { id: batchId },
      data: { isVisaGuaranteeSigned: true },
    });
  }

  async markJobOrderSigned(batchId: string) {
    return prisma.leBatch.update({
      where: { id: batchId },
      data: { isJobOrderSigned: true },
    });
  }

  async getVisaProcessContractDocsForSigning(batchId: string) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return prisma.candidateDocument.findMany({
      where: {
        candidate: {
          leBatchItems: { some: { batchId } },
          isDeleted: false,
        },
        documentType: "VISA-PROC-CON",
        uploadedAt: { gte: thirtyDaysAgo },
        isApproved: false,
      },
      select: {
        id: true,
        fileKey: true,
        candidate: {
          select: {
            id: true,
            fullName: true,
            designation: {
              select: { department: { select: { name: true } } },
            },
          },
        },
      },
    });
  }

  async markVisaProcessContractSigned(docId: string, approvedBy: string) {
    return prisma.candidateDocument.update({
      where: { id: docId },
      data: { isApproved: true, approvedBy, approvedAt: new Date() },
    });
  }

  /** Get a batch with full candidate data needed for document generation */
  async getLeBatchForDocGeneration(batchId: string) {
    return prisma.leBatch.findUnique({
      where: { id: batchId },
      include: {
        division: { select: { id: true, companyName: true, productCode: true } },
        items: {
          where: { candidate: { isDeleted: false } },
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                nameWithInitials: true,
                nicOrPassport: true,
                nationality: true,
                gender: true,
                dateOfBirth: true,
                contactNumber: true,
                email: true,
                residentialAddress: true,
                permanentAddress: true,
                divisionCode: true,
                subdivisionCode: true,
                workLocation: true,
                commencementDate: true,
                contractEndDate: true,
                basicSalary: true,
                probationPeriod: true,
                shiftTime: true,
                requestNumber: true,
                designation: { select: { title: true, department: { select: { name: true } } } },
                visaImmigration: {
                  select: {
                    relationWithCandidate: true,
                    passportFullName: true,
                    passportNumber: true,
                    passportNationality: true,
                    gender: true,
                    dateOfBirth: true,
                    employmentVisaReferences: true,
                    previousResidenceVisas: {
                      orderBy: { expiryDate: "desc" },
                      take: 1,
                      select: { expiryDate: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async getLeBatchInfo() {
    const [total, open, closed] = await Promise.all([
      prisma.leBatch.count(),
      prisma.leBatch.count({ where: { status: "OPEN" } }),
      prisma.leBatch.count({ where: { status: "CLOSED" } }),
    ]);

    return { total, open, closed };
  }

  /** Creation time of every LE batch (dashboard stats). */
  async getLeBatchesForDashboardStats() {
    return prisma.leBatch.findMany({ select: { id: true, createdAt: true } });
  }

  /** Get candidates from all OPEN batches with pagination */
  async getCandidatesFromAllOpenBatches(
    page: number,
    limit: number,
    search?: string,
    entryTypeFilter?: string
  ) {
    const skip = (page - 1) * limit;

    const openBatchIds = await prisma.leBatch.findMany({
      where: { status: "OPEN" },
      select: { id: true },
    });
    const batchIds = openBatchIds.map((b) => b.id);

    if (batchIds.length === 0) {
      return { items: [], totalCount: 0 };
    }

    const baseWhere: { batchId: { in: string[] }; candidate?: object } = {
      batchId: { in: batchIds },
    };
    const searchTrim = search?.trim().toLowerCase();

    const candidateConditions: Record<string, unknown> = {};
    if (searchTrim) {
      candidateConditions.OR = [
        { fullName: { contains: searchTrim, mode: "insensitive" as const } },
        { employeeId: { contains: searchTrim, mode: "insensitive" as const } },
        { email: { contains: searchTrim, mode: "insensitive" as const } },
        { nicOrPassport: { contains: searchTrim, mode: "insensitive" as const } },
      ];
    }
    if (entryTypeFilter && entryTypeFilter !== "all") {
      candidateConditions.entryType = entryTypeFilter;
    }
    if (Object.keys(candidateConditions).length > 0) {
      baseWhere.candidate = candidateConditions;
    }

    const where = { ...baseWhere, candidate: { isDeleted: false } };

    const [items, totalCount] = await Promise.all([
      prisma.leBatchItem.findMany({
        where,
        skip,
        take: limit,
        include: {
          candidate: {
            select: {
              id: true,
              employeeId: true,
              fullName: true,
              nameWithInitials: true,
              nicOrPassport: true,
              nationality: true,
              contactNumber: true,
              email: true,
              entryType: true,
              contractEndDate: true,
              pcecReferenceNumber: true,
              designation: {
                select: { title: true },
              },
              visaImmigration: {
                where: { relationWithCandidate: { not: "SELF" } },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  isPassportCollected: true,
                  isPassportHandOvered: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.leBatchItem.count({ where }),
    ]);

    return { items, totalCount };
  }
}
