import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";
// import type { Prisma } from "../../../../prisma/generated/prisma/client";
import { ConfigRepository } from "../../config/repository/config.repository";
import { Prisma } from "../../../../prisma/generated/prisma/client";

export class PcecRepository {
  private configRepository = new ConfigRepository();
  async createPcecBatch(data: { leBatchId: string; requestNo: string }) {
    return prisma.pcecRequestBatch.create({
      data,
    });
  }

  async addItemsToPcecBatch(items: any[]) {
    return prisma.pcecRequestItem.createMany({
      data: items,
    });
  }

  async getLastBatch() {
    return prisma.pcecRequestBatch.findFirst({
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async getOpenPcecBatches() {
    return prisma.pcecRequestBatch.findMany({
      include: {
        leBatch: true,
        items: {
          include: {
            candidate: {
              select: {
                id: true,
                employeeId: true,
                fullName: true,
                nameWithInitials: true,
                nicOrPassport: true,
                nationality: true,
                pcecReferenceNumber: true,
                designation: {
                  select: {
                    title: true,
                  },
                },
              },
            },
            leBatchItem: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /** Division / subdivision options for PCEC batch list filters. */
  async getPcecBatchFilterOptions() {
    const [divisions, items] = await Promise.all([
      prisma.divisions.findMany({
        where: { pcecRequestBatches: { some: {} } },
        select: { productCode: true, companyName: true },
        orderBy: { companyName: "asc" },
      }),
      prisma.pcecRequestItem.findMany({
        where: {
          OR: [
            { candidate: { isDeleted: false } },
            { employee: { isDeleted: false } },
          ],
        },
        select: {
          candidate: {
            select: { subdivisionCode: true, divisionCode: true },
          },
          employee: {
            select: { subdivisionCode: true, divisionCode: true },
          },
        },
      }),
    ]);

    const subdivisionMap = new Map<
      string,
      { code: string; divisionCode: string }
    >();
    for (const item of items) {
      if (item.candidate?.subdivisionCode) {
        subdivisionMap.set(item.candidate.subdivisionCode, {
          code: item.candidate.subdivisionCode,
          divisionCode: item.candidate.divisionCode ?? "",
        });
      }
      if (item.employee?.subdivisionCode) {
        subdivisionMap.set(item.employee.subdivisionCode, {
          code: item.employee.subdivisionCode,
          divisionCode: item.employee.divisionCode ?? "",
        });
      }
    }

    const codes = Array.from(subdivisionMap.keys());
    const subMeta = codes.length
      ? await prisma.subDivisions.findMany({
        where: { lobCode: { in: codes }, isActive: true },
        select: {
          lobCode: true,
          lobName: true,
          division: { select: { productCode: true } },
        },
      })
      : [];

    const nameByCode = new Map(subMeta.map((s) => [s.lobCode, s.lobName]));
    const divisionBySubCode = new Map(
      subMeta.map((s) => [s.lobCode, s.division.productCode]),
    );

    const subdivisionOptions = Array.from(subdivisionMap.values())
      .map((o) => ({
        code: o.code,
        name: nameByCode.get(o.code) ?? o.code,
        divisionCode:
          o.divisionCode || divisionBySubCode.get(o.code) || "",
      }))
      .sort((a, b) => a.code.localeCompare(b.code));

    return {
      divisions: divisions.map((d) => ({
        code: d.productCode,
        name: d.companyName,
      })),
      subdivisionOptions,
    };
  }

  /** Paginated and filtered PCEC batches - list only, no candidate/details. Full details via getPcecBatchById when View is clicked. */
  async getPcecBatchesPaginated(
    page: number,
    limit: number,
    search?: string,
    status?: "OPEN" | "APPROVED" | "all",
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
    purpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING",
    divisionCode?: string,
    subDivisionCode?: string,
    excludePurpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING",
  ) {
    const skip = (page - 1) * limit;
    const searchTrim = search?.trim().toLowerCase();
    const statusFilter =
      status === "OPEN" || status === "APPROVED" ? status : undefined;

    const where: Prisma.PcecRequestBatchWhereInput = {
      items: {
        some: {
          OR: [
            { candidate: { isDeleted: false } },
            { employee: { isDeleted: false } },
          ],
        },
      },
    };
    if (searchTrim) {
      where.requestNo = { contains: searchTrim, mode: "insensitive" as const };
    }
    if (statusFilter) {
      where.status = statusFilter;
    }
    if (batchType) {
      where.batchType = batchType;
    }
    if (purpose) {
      where.purpose = purpose;
    } else if (excludePurpose) {
      where.purpose = { not: excludePurpose };
    }
    if (divisionCode && divisionCode !== "all") {
      where.division = { productCode: divisionCode };
    }
    if (subDivisionCode && subDivisionCode !== "all") {
      where.items = {
        some: {
          OR: [
            { candidate: { subdivisionCode: subDivisionCode } },
            { employee: { subdivisionCode: subDivisionCode } },
          ],
        },
      };
    }

    const whereClause = Object.keys(where).length > 0 ? where : undefined;

    const [batches, totalCount] = await Promise.all([
      prisma.pcecRequestBatch.findMany({
        where: whereClause,
        skip,
        take: limit,
        select: {
          id: true,
          requestNo: true,
          status: true,
          createdAt: true,
          leBatchId: true,
          batchType: true,
          purpose: true,
          division: {
            select: { id: true, companyName: true, productCode: true },
          },
          subDivision: {
            select: { lobCode: true, lobName: true },
          },
          documentKeys: true,
          _count: {
            select: {
              items: {
                where: {
                  OR: [
                    { candidate: { isDeleted: false } },
                    { employee: { isDeleted: false } },
                  ],
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.pcecRequestBatch.count({
        where: whereClause,
      }),
    ]);

    return {
      batches,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  /** Full batch with items/candidates - used for download, approve, etc. */
  async getPcecBatchById(id: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id },
      include: {
        leBatch: true,
        items: {
          include: {
            candidate: {
              include: {
                designation: true,
                visaImmigration: true,
              },
            },
            leBatchItem: true,
          },
        },
      },
    });
  }

  /** Lightweight batch summary for details page header - no items/candidates. Use getPcecBatchCandidates for the list. */
  async getPcecBatchSummary(id: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id },
      select: {
        id: true,
        requestNo: true,
        status: true,
        leBatchId: true,
        createdAt: true,
        batchType: true,
        purpose: true,
        leBatch: {
          select: {
            batchType: true,
            purpose: true,
          },
        },
        _count: {
          select: {
            items: {
              where: {
                OR: [
                  { candidate: { isDeleted: false } },
                  { employee: { isDeleted: false } },
                ],
              },
            },
          },
        },
      },
    });
  }

  async approvePcecBatch(id: string) {
    return prisma.pcecRequestBatch.update({
      where: { id },
      data: {
        isApproved: true,
        status: "APPROVED",
      },
    });
  }

  async getPcecBatchCandidates(
    pcecBatchId: string,
    page: number,
    limit: number,
    search?: string,
    coverLetterFilter?: "all" | "uploaded" | "pending",
  ) {
    const skip = (page - 1) * limit;
    const searchTrim = search?.trim();
    const candidateWhere: Record<string, unknown> = { isDeleted: false };
    if (searchTrim) {
      candidateWhere.OR = [
        { fullName: { contains: searchTrim, mode: "insensitive" as const } },
        { employeeId: { contains: searchTrim, mode: "insensitive" as const } },
        {
          pcecReferenceNumber: {
            contains: searchTrim,
            mode: "insensitive" as const,
          },
        },
        { email: { contains: searchTrim, mode: "insensitive" as const } },
        {
          nicOrPassport: { contains: searchTrim, mode: "insensitive" as const },
        },
        {
          visaImmigration: {
            some: {
              OR: [
                {
                  passportFullName: {
                    contains: searchTrim,
                    mode: "insensitive" as const,
                  },
                },
                {
                  passportNumber: {
                    contains: searchTrim,
                    mode: "insensitive" as const,
                  },
                },
              ],
            },
          },
        },
      ];
    }
    // Resolve which candidateIds have a valid cover letter (respects leReapplyDate).
    // A doc is valid when: leReapplyDate IS NULL (any doc counts) OR
    // the latest doc's uploadedAt >= leReapplyDate.
    let coverLetterCandidateIds: string[] | null = null;
    if (coverLetterFilter === "uploaded" || coverLetterFilter === "pending") {
      const rows = await prisma.$queryRaw<{ candidateId: string }[]>`
        SELECT pi."candidateId"
        FROM "PcecRequestItem" pi
        JOIN "Candidate" c ON c.id = pi."candidateId"
        WHERE pi."pcecBatchId" = ${pcecBatchId}::uuid
          AND pi."candidateId" IS NOT NULL
          AND (
            (
              c."leReapplyDate" IS NULL
              AND EXISTS (
                SELECT 1 FROM "CandidateDocument" ed
                WHERE ed."candidateId" = c.id
                  AND ed."documentType" = ${DOCUMENT_TYPES.PCEC_COVER_LETTER}
                  AND ed."visaImmigrationId" IS NULL
              )
            )
            OR
            (
              c."leReapplyDate" IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM "CandidateDocument" ed
                WHERE ed."candidateId" = c.id
                  AND ed."documentType" = ${DOCUMENT_TYPES.PCEC_COVER_LETTER}
                  AND ed."visaImmigrationId" IS NULL
                  AND ed."uploadedAt" >= c."leReapplyDate"
              )
            )
          )
      `;
      coverLetterCandidateIds = rows.map((r) => r.candidateId);
    }

    if (coverLetterFilter === "uploaded") {
      candidateWhere.id = {
        in:
          coverLetterCandidateIds!.length > 0
            ? coverLetterCandidateIds!
            : ["__none__"],
      };
    } else if (coverLetterFilter === "pending") {
      candidateWhere.id = {
        notIn:
          coverLetterCandidateIds!.length > 0
            ? coverLetterCandidateIds!
            : ["__none__"],
      };
    }

    const where =
      Object.keys(candidateWhere).length > 0
        ? { pcecBatchId, candidate: candidateWhere }
        : { pcecBatchId };

    const [items, totalCount] = await Promise.all([
      prisma.pcecRequestItem.findMany({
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
              isPcecCleared: true,
              designation: {
                select: { title: true },
              },
              leReapplyDate: true,
              documents: {
                where: { documentType: "PCEC-COVER-LETTER" },
                select: { id: true, uploadedAt: true },
              },
              visaImmigration: {
                where: {
                  relationWithCandidate: {
                    not: "SELF",
                  },
                },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  passportNationality: true,
                },
              },
            },
          },
          leBatchItem: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.pcecRequestItem.count({ where }),
    ]);

    return { items, totalCount };
  }

  async getPcecBatchInfo() {
    const [total, open, approved] = await Promise.all([
      prisma.pcecRequestBatch.count(),
      prisma.pcecRequestBatch.count({ where: { status: "OPEN" } }),
      prisma.pcecRequestBatch.count({ where: { status: "APPROVED" } }),
    ]);

    return { total, open, approved };
  }

  /** Find the single open EMPLOYEE-type PCEC batch, if any. */
  async getOpenEmployeeBatch(divisionId: string) {
    return prisma.pcecRequestBatch.findFirst({
      where: {
        batchType: "EMPLOYEE",
        status: "OPEN",
        purpose: "RENEWAL",
        divisionId,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Find the single open EMPLOYEE-type RESTAMPING PCEC batch, if any. */
  async getOpenRestampingBatch(divisionId: string) {
    return prisma.pcecRequestBatch.findFirst({
      where: {
        batchType: "EMPLOYEE",
        status: "OPEN",
        purpose: "RESTAMPING",
        divisionId,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Get the last EMPLOYEE-type batch (for requestNo sequence). */
  async getLastEmployeeBatch() {
    return prisma.pcecRequestBatch.findFirst({
      where: { batchType: "EMPLOYEE" },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Create a new EMPLOYEE-type PCEC batch (no leBatchId). */
  async createEmployeeBatch(
    requestNo: string,
    purpose: "RESTAMPING" | "ONBOARDING" | "RENEWAL" | "ONBOARDING",
    divisionId: string,
  ) {
    return prisma.pcecRequestBatch.create({
      data: { batchType: "EMPLOYEE", requestNo, purpose, divisionId },
    });
  }

  /** Add an employee as a PcecRequestItem (no leBatchItemId / candidateId). */
  async addEmployeeItemToBatch(batchId: string, employeeId: string) {
    return prisma.pcecRequestItem.create({
      data: { pcecBatchId: batchId, employeeId },
    });
  }

  /** Check if an employee already has an item in a given batch. */
  async findEmployeeItemInBatch(batchId: string, employeeId: string) {
    return prisma.pcecRequestItem.findFirst({
      where: { pcecBatchId: batchId, employeeId },
    });
  }

  async getAllPcecBatches() {
    return prisma.pcecRequestBatch.findMany({ orderBy: { createdAt: "desc" } });
  }

  async findTodayPcecBatchByLeBatchId(leBatchId: string, today: Date, tomorrow: Date) {
    return prisma.pcecRequestBatch.findFirst({
      where: { leBatchId, createdAt: { gte: today, lt: tomorrow } },
      include: { _count: { select: { items: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  async createCandidatePcecBatch(data: { leBatchId: string; requestNo: string; divisionId: string; subDivisionId: string }) {
    return prisma.pcecRequestBatch.create({
      data,
      include: { _count: { select: { items: true } } },
    });
  }

  async createDependantPcecBatch(data: { leBatchId: string; requestNo: string; divisionId: string; subDivisionId: string }) {
    return prisma.pcecRequestBatch.create({
      data: { ...data, batchType: "DEPENDANT" },
      include: { _count: { select: { items: true } } },
    });
  }

  async getBatchDocumentStats(batchId: string) {
    const [total, withContract, withContractApproved, withRecommendation, firstItem] = await Promise.all([
      prisma.pcecRequestItem.count({
        where: { pcecBatchId: batchId, employeeId: { not: null }, employee: { isDeleted: false } },
      }),
      prisma.$queryRaw<[{ count: number }]>`
        SELECT COUNT(DISTINCT pi."employeeId")::int AS count
        FROM "PcecRequestItem" pi
        JOIN "Employee" e ON e.id = pi."employeeId"
        WHERE pi."pcecBatchId" = ${batchId}
          AND EXISTS (
            SELECT 1 FROM "EmployeeDocument" ed
            WHERE ed."employeeId" = e.id
              AND ed."documentType" = ${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}
              AND ed."contractEndDate" = e."contractEndDate"
          )
      `,
      prisma.$queryRaw<[{ count: number }]>`
        SELECT COUNT(DISTINCT pi."employeeId")::int AS count
        FROM "PcecRequestItem" pi
        JOIN "Employee" e ON e.id = pi."employeeId"
        WHERE pi."pcecBatchId" = ${batchId}
          AND EXISTS (
            SELECT 1 FROM "EmployeeDocument" ed
            WHERE ed."employeeId" = e.id
              AND ed."documentType" = ${DOCUMENT_TYPES.VISA_PROCESS_CONTRACT}
              AND ed."contractEndDate" = e."contractEndDate"
              AND ed."isApproved" = true
          )
      `,
      prisma.$queryRaw<[{ count: number }]>`
        SELECT COUNT(DISTINCT pi."employeeId")::int AS count
        FROM "PcecRequestItem" pi
        JOIN "Employee" e ON e.id = pi."employeeId"
        JOIN "PcecRequestBatch" b ON b.id = pi."pcecBatchId"
        WHERE pi."pcecBatchId" = ${batchId}
          AND EXISTS (
            SELECT 1 FROM "EmployeeDocument" ed
            WHERE ed."employeeId" = e.id
              AND ed."documentType" = ${DOCUMENT_TYPES.RECOMMENDATION_LETTER}
              AND ed."uploadedAt" >= b."createdAt"
          )
      `,
      prisma.pcecRequestItem.findFirst({
        where: { pcecBatchId: batchId, employeeId: { not: null }, employee: { isDeleted: false } },
        select: { employee: { select: { divisionCode: true } } },
      }),
    ]);

    return {
      total,
      contractCount: Number((withContract as any[])[0]?.count ?? 0),
      contractApprovedCount: Number((withContractApproved as any[])[0]?.count ?? 0),
      recommendationCount: Number((withRecommendation as any[])[0]?.count ?? 0),
      firstItemDivisionCode: firstItem?.employee?.divisionCode ?? null,
    };
  }

  async getBatchWithEmployeesOnboarding(batchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                nicOrPassport: true,
                nationality: true,
                contractEndDate: true,
                designation: { select: { title: true } },
                visaImmigration: {
                  select: {
                    passportFullName: true,
                    passportNumber: true,
                    relationWithCandidate: true,
                    passportNationality: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async getBatchWithEmployeesRenewal(batchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                nicOrPassport: true,
                nationality: true,
                contractEndDate: true,
                designation: { select: { title: true } },
                visaImmigration: {
                  select: {
                    passportFullName: true,
                    passportNumber: true,
                    relationWithCandidate: true,
                    passportNationality: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /** Employee ids in a PCEC batch (employee batches). */
  async findEmployeeIdsInBatch(pcecBatchId: string): Promise<string[]> {
    const rows = await prisma.pcecRequestItem.findMany({
      where: { pcecBatchId, employeeId: { not: null }, employee: { isDeleted: false } },
      select: { employeeId: true },
    });
    return rows.map((r) => r.employeeId!).filter(Boolean);
  }

  async getBatchWithEmployeesRestamping(batchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                contractEndDate: true,
                designation: { select: { title: true } },
                visaImmigration: {
                  where: { relationWithCandidate: "SELF" },
                  select: {
                    passportNumber: true,
                    residenceVisaNumber: true,
                    residenceVisaIssuedDate: true,
                    previousPassports: {
                      orderBy: { createdAt: "desc" },
                      take: 1,
                      select: { passportNumber: true },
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

  async getBatchWithEmployeesContracts(batchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                nameWithInitials: true,
                nicOrPassport: true,
                nationality: true,
                gender: true,
                residentialAddress: true,
                permanentAddress: true,
                divisionCode: true,
                workLocation: true,
                commencementDate: true,
                contractEndDate: true,
                basicSalary: true,
                probationPeriod: true,
                shiftTime: true,
                subdivisionCode: true,
                designation: { select: { title: true } },
                visaImmigration: {
                  where: { relationWithCandidate: "SELF" },
                  select: { previousResidenceVisas: true },
                },
              },
            },
          },
        },
      },
    });
  }

  async getBatchWithEmployeesForSigning(batchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                contractEndDate: true,
                documents: {
                  where: { documentType: DOCUMENT_TYPES.VISA_PROCESS_CONTRACT },
                  select: { id: true, fileKey: true, contractEndDate: true },
                },
              },
            },
          },
        },
      },
    });
  }

  async getBatchWithEmployeesForRecommendation(batchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { employeeId: { not: null }, employee: { isDeleted: false } },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                nicOrPassport: true,
                nationality: true,
                gender: true,
                dateOfBirth: true,
                contactNumber: true,
                email: true,
                contractEndDate: true,
                visaImmigration: {
                  select: {
                    passportFullName: true,
                    passportNumber: true,
                    passportNationality: true,
                    gender: true,
                    dateOfBirth: true,
                    relationWithCandidate: true,
                    employmentVisaReferences: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async updateBatchDocumentKeys(batchId: string, documentKeys: string[]) {
    return prisma.pcecRequestBatch.update({ where: { id: batchId }, data: { documentKeys } });
  }

  async findOrCreateEmployeePcecBatch(
    tx: any,
    params: { purpose: "RENEWAL" | "RESTAMPING"; divisionId: string; subDivisionId?: string | null },
  ) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let batch = await tx.pcecRequestBatch.findFirst({
      where: {
        batchType: "EMPLOYEE",
        status: "OPEN",
        purpose: params.purpose,
        divisionId: params.divisionId,
        subDivisionId: params.subDivisionId ?? null,
        createdAt: { gte: today, lt: tomorrow },
      },
      include: { _count: { select: { items: true } } },
      orderBy: { createdAt: "desc" },
    });

    if (!batch || batch._count.items >= ENV.PCEC_BATCH_MAX_SIZE) {
      const requestNo = await this.configRepository.getNextPcecRequestNo(tx);
      batch = await tx.pcecRequestBatch.create({
        data: {
          batchType: "EMPLOYEE",
          requestNo,
          purpose: params.purpose,
          divisionId: params.divisionId,
          ...(params.subDivisionId && { subDivisionId: params.subDivisionId }),
        },
        include: { _count: { select: { items: true } } },
      });
    }

    return batch;
  }

  async addEmployeeToPcecBatch(tx: any, pcecBatchId: string, employeeId: string) {
    const alreadyInBatch = await tx.pcecRequestItem.findFirst({
      where: { pcecBatchId, employeeId },
    });
    if (!alreadyInBatch) {
      await tx.pcecRequestItem.create({
        data: { pcecBatchId, employeeId },
      });
    }
  }

  async getPcecBatchWithItems(pcecBatchId: string) {
    return prisma.pcecRequestBatch.findUnique({
      where: { id: pcecBatchId },
      include: {
        items: {
          include: {
            leBatchItem: {
              where: { candidate: { isDeleted: false } },
              include: {
                candidate: {
                  select: {
                    id: true,
                    fullName: true,
                    nicOrPassport: true,
                    nationality: true,
                    contractEndDate: true,
                    visaImmigration: true,
                    pcecReferenceNumber: true,
                    designation: { select: { title: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /** Check if an employee already has any PCEC item (across all batches). */
  async findEmployeeItemByEmployeeId(employeeId: string) {
    return prisma.pcecRequestItem.findFirst({
      where: { employeeId },
    });
  }

  /** Get paginated employees in an EMPLOYEE-type PCEC batch. */
  async getPcecBatchEmployees(
    batchId: string,
    page: number,
    limit: number,
    search?: string,
    filterNoCoverLetter = false,
  ) {
    const skip = (page - 1) * limit;
    const searchTrim = search?.trim();

    const where: any = {
      pcecBatchId: batchId,
      employeeId: { not: null },
      employee: { isDeleted: false }
    };

    if (filterNoCoverLetter) {
      // Employees who already have a cover letter uploaded for this PCEC batch cycle
      const withCoverLetter = await prisma.$queryRaw<{ employeeId: string }[]>`
        SELECT pi."employeeId"
        FROM "PcecRequestItem" pi
        JOIN "Employee" e ON e.id = pi."employeeId"
        JOIN "PcecRequestBatch" b ON b.id = pi."pcecBatchId"
        WHERE pi."pcecBatchId" = ${batchId}
          AND EXISTS (
            SELECT 1 FROM "EmployeeDocument" ed
            WHERE ed."employeeId" = e.id
              AND ed."documentType" = ${DOCUMENT_TYPES.PCEC_COVER_LETTER}
              AND ed."uploadedAt" >= b."createdAt"
          )
      `;
      const coveredIds = withCoverLetter
        .map((r) => r.employeeId)
        .filter(Boolean);
      where.employeeId = {
        notIn: coveredIds.length > 0 ? coveredIds : ["__none__"],
      };
    }

    if (searchTrim) {
      where.employee = {
        ...(where.employee ?? {}),
        OR: [
          { fullName: { contains: searchTrim, mode: "insensitive" as const } },
          {
            employeeId: { contains: searchTrim, mode: "insensitive" as const },
          },
          { email: { contains: searchTrim, mode: "insensitive" as const } },
          {
            nicOrPassport: {
              contains: searchTrim,
              mode: "insensitive" as const,
            },
          },
        ],
      };
    }

    const [items, totalCount] = await Promise.all([
      prisma.pcecRequestItem.findMany({
        where,
        skip,
        take: limit,
        include: {
          pcecBatch: { select: { createdAt: true } },
          employee: {
            select: {
              id: true,
              employeeId: true,
              fullName: true,
              nationality: true,
              contractEndDate: true,
              nicOrPassport: true,
              isPassportCollected: true,
              isPassportHandOvered: true,
              documents: {
                where: {
                  documentType: { in: [DOCUMENT_TYPES.PCEC_COVER_LETTER, DOCUMENT_TYPES.VISA_PROCESS_CONTRACT] },
                  contractEndDate: { not: null },
                },
                select: { id: true, documentType: true, fileKey: true, contractEndDate: true, uploadedAt: true },
                orderBy: { uploadedAt: "desc" as const },
              },
              visaImmigration: {
                where: { relationWithCandidate: { not: "SELF" } },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportNumber: true,
                  passportFullName: true,
                  passportNationality: true,
                  passportDateExpiry: true,
                  passportDateIssued: true,
                  gender: true,
                  dateOfBirth: true,
                  isPassportCollected: true,
                  isPassportHandOvered: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.pcecRequestItem.count({ where }),
    ]);
    const mappedItems = items.map((item) => {
      const emp = item.employee;
      const coverLetterDoc = emp?.documents?.find(d => d.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER) ?? null;
      const hasDocumentUploaded =
        !!coverLetterDoc &&
        !!coverLetterDoc.contractEndDate &&
        !!emp?.contractEndDate &&
        new Date(coverLetterDoc.contractEndDate).getTime() ===
        new Date(emp.contractEndDate).getTime();
      return { ...item, hasDocumentUploaded };
    });

    return { items: mappedItems, totalCount };
  }

  async findBatchByCandidateId(candidateId: string) {
    const batchItem = await prisma.pcecRequestItem.findFirst({
      where: { candidateId, pcecBatch: { batchType: { not: "DEPENDANT" } } },
      include: { pcecBatch: true },
      orderBy: { createdAt: "desc" },
    });
    return batchItem?.pcecBatch ?? null;
  }

  /** The latest PCEC batch approval status per candidate (own batches, not
   *  dependants'), for the given candidates — picked with a single
   *  DISTINCT ON query so Postgres does the "latest per candidate" work
   *  directly, with no intermediate row set materialized in Node. Used to
   *  batch-compute onboarding timeline stages for list-page stage filters. */
  async findLatestBatchItemsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.$queryRaw<Array<{ candidateId: string; isApproved: boolean }>>(Prisma.sql`
      SELECT DISTINCT ON (pri."candidateId")
        pri."candidateId" AS "candidateId",
        prb."isApproved" AS "isApproved"
      FROM "PcecRequestItem" pri
      JOIN "PcecRequestBatch" prb ON prb."id" = pri."pcecBatchId"
      WHERE pri."candidateId" IN (${Prisma.join(candidateIds)})
        AND prb."batchType" != 'DEPENDANT'
      ORDER BY pri."candidateId", pri."createdAt" DESC
    `);
  }
}
