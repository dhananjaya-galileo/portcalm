import { Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

export class DieRequestRepository {
  async findBatchBybatchId(batchId: string) {
    return prisma.dieRequestBatch.findUnique({
      where: { id: batchId },
    });
  }

  /** Employee ids in a DIE batch (EMPLOYEE / DEPENDANT batches). */
  async findEmployeeIdsInBatch(batchId: string): Promise<string[]> {
    const rows = await prisma.dieRequestCandidate.findMany({
      where: { dieRequestBatchId: batchId, employeeId: { not: null } },
      select: { employeeId: true },
    });
    return rows.map((r) => r.employeeId!).filter(Boolean);
  }

  async createDieRequestBatch(data: {
    pcecRefNo: string;
    coverLetterIssueDate?: Date;
    coverLetterKey?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  }) {
    // Use raw SQL to avoid schema/DB mismatch - only insert columns that exist in migrations
    const id = crypto.randomUUID();
    const coverLetterIssueDateVal = data.coverLetterIssueDate
      ? data.coverLetterIssueDate.toISOString()
      : null;
    const batchType = data.batchType ?? "CANDIDATE";
    const coverLetterKeyVal = data.coverLetterKey ?? null;
    const result = await prisma.$queryRaw<
      Array<{
        id: string;
        batchType: string;
        pcecRefNo: string;
        coverLetterIssueDate: Date | null;
        coverLetterKey: string | null;
        status: string;
        isApproved: boolean;
        approvedBy: string | null;
        createdAt: Date;
      }>
    >`INSERT INTO "DieRequestBatch" ("id", "batchType", "pcecRefNo", "coverLetterIssueDate", "coverLetterKey", "status", "isApproved", "createdAt")
             VALUES (${id}, ${batchType}::"DieBatchType", ${data.pcecRefNo}, ${coverLetterIssueDateVal}::timestamp, ${coverLetterKeyVal}, 'OPEN', false, NOW())
             RETURNING id, "batchType", "pcecRefNo", "coverLetterIssueDate", "coverLetterKey", status, "isApproved", "approvedBy", "createdAt"`;
    const row = result[0];
    if (!row) throw new Error("Failed to create DieRequestBatch");
    return {
      id: row.id,
      batchType: row.batchType,
      pcecRefNo: row.pcecRefNo,
      coverLetterIssueDate: row.coverLetterIssueDate,
      coverLetterKey: row.coverLetterKey,
      requestLetterKey: null,
      issueDate: null,
      status: row.status,
      isApproved: row.isApproved,
      approvedBy: row.approvedBy,
      createdAt: row.createdAt,
    };
  }

  async findOpenBatch(_tx?: Prisma.TransactionClient) {
    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        batchType: string;
        pcecRefNo: string;
        coverLetterIssueDate: Date | null;
        coverLetterKey: string | null;
        requestLetterKey: string | null;
        issueDate: Date | null;
        status: string;
        isApproved: boolean;
        approvedBy: string | null;
        createdAt: Date;
      }>
    >`SELECT id, "batchType", "pcecRefNo", "coverLetterIssueDate", "coverLetterKey", "issueDate", status, "isApproved", "approvedBy", "createdAt"
       FROM "DieRequestBatch"
       WHERE status = 'OPEN'
       ORDER BY "createdAt" DESC
       LIMIT 1`;
    const row = rows[0];
    return row ? { ...row, requestLetterKey: null } : null;
  }

  async getAllBatches() {
    const batches = await prisma.$queryRaw<
      Array<{
        id: string;
        batchType: string;
        pcecRefNo: string;
        coverLetterIssueDate: Date | null;
        coverLetterKey: string | null;
        requestLetterKey: string | null;
        documentKeys: string[] | null;
        issueDate: Date | null;
        status: string;
        isApproved: boolean;
        approvedBy: string | null;
        createdAt: Date;
      }>
    >`SELECT id, "batchType", "pcecRefNo", "coverLetterIssueDate", "coverLetterKey", "requestLetterKey", "documentKeys", "issueDate", status, "isApproved", "approvedBy", "createdAt"
       FROM "DieRequestBatch"
       ORDER BY "createdAt" DESC`;

    const batchIds = batches.map((b) => b.id);
    if (batchIds.length === 0) {
      return batches.map((b) => ({
        ...b,
        requestLetterKey: null,
        candidates: [],
      }));
    }

    const candidates = await prisma.$queryRaw<
      Array<{
        id: string;
        dieRequestBatchId: string;
        candidateId: string;
        candidate_id: string;
        candidate_employeeId: string | null;
        candidate_fullName: string | null;
        candidate_nameWithInitials: string | null;
        candidate_nicOrPassport: string | null;
        candidate_nationality: string | null;
        designation_title: string | null;
      }>
    >`SELECT dc.id, dc."dieRequestBatchId", dc."candidateId",
              c.id as candidate_id, c."employeeId" as candidate_employeeId, c."fullName" as candidate_fullName,
              c."nameWithInitials" as candidate_nameWithInitials, c."nicOrPassport" as candidate_nicOrPassport,
              c."nationality" as candidate_nationality, d.title as designation_title
       FROM "DieRequestCandidate" dc
       JOIN "Candidate" c ON c.id = dc."candidateId"
       LEFT JOIN "Designation" d ON d.id = c."designationId"
       WHERE dc."dieRequestBatchId" = ANY(${batchIds}::uuid[])`;

    const candidatesByBatch = new Map<string, typeof candidates>();
    for (const c of candidates) {
      const list = candidatesByBatch.get(c.dieRequestBatchId) || [];
      list.push(c);
      candidatesByBatch.set(c.dieRequestBatchId, list);
    }

    return batches.map((b) => ({
      ...b,
      requestLetterKey: b.requestLetterKey ?? null,
      candidates: (candidatesByBatch.get(b.id) || []).map((c) => ({
        id: c.id,
        dieRequestBatchId: c.dieRequestBatchId,
        candidateId: c.candidateId,
        candidate: {
          id: c.candidate_id,
          employeeId: c.candidate_employeeId,
          fullName: c.candidate_fullName,
          nameWithInitials: c.candidate_nameWithInitials,
          nicOrPassport: c.candidate_nicOrPassport,
          nationality: c.candidate_nationality,
          designation: c.designation_title
            ? { title: c.designation_title }
            : null,
        },
      })),
    }));
  }

  async getAllBatchesPaginated(
    page: number,
    limit: number,
    search?: string,
    status?: "all" | "OPEN" | "CLOSED",
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
  ) {
    const skip = (page - 1) * limit;
    const searchTrim = search?.trim().toLowerCase();
    const statusFilter =
      status === "OPEN" || status === "CLOSED" ? status : undefined;

    const whereConditions: Prisma.Sql[] = [Prisma.sql`1=1`];

    if (searchTrim) {
      whereConditions.push(Prisma.sql`"pcecRefNo" ILIKE ${`%${searchTrim}%`}`);
    }
    if (statusFilter) {
      whereConditions.push(Prisma.sql`status = ${statusFilter}`);
    }
    if (batchType) {
      whereConditions.push(Prisma.sql`"batchType" = ${batchType}`);
    }

    const whereClause = Prisma.join(whereConditions, " AND ");

    const [batches, countResult] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          id: string;
          batchType: string;
          pcecRefNo: string;
          coverLetterIssueDate: Date | null;
          coverLetterKey: string | null;
          requestLetterKey: string | null;
          documentKeys: string[] | null;
          issueDate: Date | null;
          status: string;
          isApproved: boolean;
          approvedBy: string | null;
          createdAt: Date;
        }>
      >`SELECT id, "batchType", "pcecRefNo", "coverLetterIssueDate", "coverLetterKey", "requestLetterKey", "documentKeys", "issueDate", status, "isApproved", "approvedBy", "createdAt"
         FROM "DieRequestBatch"
         WHERE ${whereClause}
         ORDER BY "createdAt" DESC
         LIMIT ${limit} OFFSET ${skip}`,
      prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*)::bigint as count FROM "DieRequestBatch" WHERE ${whereClause}`,
    ]);

    const totalCount = Number(countResult[0]?.count ?? 0);

    // Fetch only candidate counts per batch (not full candidate data). Full details via getDieBatchCandidates when View is clicked.
    const batchIds = batches.map((b) => b.id);
    const emptyBatches = batches.map((b) => ({
      ...b,
      requestLetterKey: null,
      documentKeys: b.documentKeys ?? [],
      candidates: [],
    }));
    if (batchIds.length === 0) {
      return {
        batches: emptyBatches,
        totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      };
    }

    const [candidates, employeeEntries] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          id: string;
          dieRequestBatchId: string;
          candidateId: string;
          candidate_id: string;
          candidate_employeeId: string | null;
          candidate_fullName: string | null;
          candidate_nameWithInitials: string | null;
          candidate_nicOrPassport: string | null;
          candidate_nationality: string | null;
          designation_title: string | null;
        }>
      >`SELECT dc.id, dc."dieRequestBatchId", dc."candidateId",
                c.id as candidate_id, c."employeeId" as candidate_employeeId, c."fullName" as candidate_fullName,
                c."nameWithInitials" as candidate_nameWithInitials, c."nicOrPassport" as candidate_nicOrPassport,
                c."nationality" as candidate_nationality, d.title as designation_title
         FROM "DieRequestCandidate" dc
         JOIN "Candidate" c ON c.id = dc."candidateId" AND c."isDeleted" = false
         LEFT JOIN "Designation" d ON d.id = c."designationId"
         WHERE dc."dieRequestBatchId" = ANY(${batchIds}::uuid[])`,
      prisma.$queryRaw<
        Array<{
          id: string;
          dieRequestBatchId: string;
          employeeId: string;
          emp_id: string;
          emp_employeeId: string | null;
          emp_fullName: string | null;
          emp_nicOrPassport: string | null;
          emp_nationality: string | null;
        }>
      >`SELECT dc.id, dc."dieRequestBatchId", dc."employeeId",
                e.id as emp_id, e."employeeId" as emp_employeeId, e."fullName" as emp_fullName,
                e."nicOrPassport" as emp_nicOrPassport, e."nationality" as emp_nationality
         FROM "DieRequestCandidate" dc
         JOIN "Employee" e ON e.id = dc."employeeId" AND e."isDeleted" = false
         WHERE dc."dieRequestBatchId" = ANY(${batchIds}::uuid[])`,
    ]);

    const candidatesByBatch = new Map<string, typeof candidates>();
    for (const c of candidates) {
      const list = candidatesByBatch.get(c.dieRequestBatchId) || [];
      list.push(c);
      candidatesByBatch.set(c.dieRequestBatchId, list);
    }

    const employeesByBatch = new Map<string, typeof employeeEntries>();
    for (const e of employeeEntries) {
      const list = employeesByBatch.get(e.dieRequestBatchId) || [];
      list.push(e);
      employeesByBatch.set(e.dieRequestBatchId, list);
    }

    const mappedBatches = batches.map((b) => {
      const isEmployeeBatch = b.batchType === "EMPLOYEE" || b.batchType === "DEPENDANT";
      const candidateItems = (candidatesByBatch.get(b.id) || []).map((c) => ({
        id: c.id,
        dieRequestBatchId: c.dieRequestBatchId,
        candidateId: c.candidateId,
        candidate: {
          id: c.candidate_id,
          employeeId: c.candidate_employeeId,
          fullName: c.candidate_fullName,
          nameWithInitials: c.candidate_nameWithInitials,
          nicOrPassport: c.candidate_nicOrPassport,
          nationality: c.candidate_nationality,
          designation: c.designation_title
            ? { title: c.designation_title }
            : null,
        },
      }));
      const employeeItems = (employeesByBatch.get(b.id) || []).map((e) => ({
        id: e.id,
        dieRequestBatchId: e.dieRequestBatchId,
        employeeId: e.employeeId,
        employee: {
          id: e.emp_id,
          employeeId: e.emp_employeeId,
          fullName: e.emp_fullName,
          nicOrPassport: e.emp_nicOrPassport,
          nationality: e.emp_nationality,
        },
      }));
      return {
        ...b,
        requestLetterKey: b.requestLetterKey ?? null,
        candidates: isEmployeeBatch ? employeeItems : candidateItems,
      };
    });

    return {
      batches: mappedBatches,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getDieBatchCandidates(
    batchId: string,
    page: number,
    limit: number,
    filters?: { search?: string; nationality?: string },
  ) {
    const skip = (page - 1) * limit;

    // Search and nationality are applied here, on the whole batch, so the page count and
    // total match the filter. (The screen used to filter only the rows of the current page,
    // so a candidate on page 2 was reported as "No candidates in this batch": PP-1302.)
    const candidateWhere: Prisma.CandidateWhereInput = { isDeleted: false };
    const tokens = (filters?.search ?? "").trim().split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      // every word must match one of the fields, so "Perera Kumar" finds "Kumar Perera"
      candidateWhere.AND = tokens.map((t) => ({
        OR: [
          { fullName: { contains: t, mode: "insensitive" as const } },
          { nameWithInitials: { contains: t, mode: "insensitive" as const } },
          { employeeId: { contains: t, mode: "insensitive" as const } },
          { nicOrPassport: { contains: t, mode: "insensitive" as const } },
          { email: { contains: t, mode: "insensitive" as const } },
        ],
      }));
    }
    if (filters?.nationality) candidateWhere.nationality = filters.nationality;
    const where: Prisma.DieRequestCandidateWhereInput = {
      dieRequestBatchId: batchId,
      candidate: candidateWhere,
    };

    const [items, totalCount] = await Promise.all([
      prisma.dieRequestCandidate.findMany({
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
              isPassport: true,
              contactNumber: true,
              email: true,
              entryType: true,
              contractEndDate: true,
              isLeVisaIssued: true,
              hcuAppointmentConfirm: true,
              isHcuCleared: true,
              isPassportHandOvered: true,
              isPassportCollected: true,
              divisionCode: true,
              arrivalDateTime: true,
              leReapplyDate: true,
              visaImmigration: {
                where: { relationWithCandidate: "SELF" },
                select: {
                  id: true,
                  candidateId: true,
                  relationWithCandidate: true,
                  healthCheckAppointment: true,
                  healthCheckAppointmentTime: true,
                  healthCheckResultStatus: true,
                  arrivalDateToSriLanka: true,
                },
              },
              pcecCoverLetterApproval: {
                select: {
                  id: true,
                  status: true,
                  heldAt: true,
                  notes: true,
                  reviewedBy: true,
                  reviewedAt: true,
                  uploadedAt: true,
                  expiresAt: true,
                  resubmissionStatus: true,
                  resubmissionReason: true,
                  resubmissionRequestedAt: true,
                  resubmissionNotes: true,
                },
              },
              designation: {
                select: { title: true },
              },
              documents: {
                select: {
                  id: true,
                  documentType: true,
                  fileName: true,
                  fileKey: true,
                  uploadedAt: true,
                  isApproved: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.dieRequestCandidate.count({ where }),
    ]);

    return { items, totalCount };
  }

  /** Distinct nationalities in a batch, for the filter dropdown (not limited to the current page). */
  async getDieBatchCandidateNationalities(batchId: string): Promise<string[]> {
    const rows = await prisma.dieRequestCandidate.findMany({
      where: { dieRequestBatchId: batchId, candidate: { isDeleted: false } },
      select: { candidate: { select: { nationality: true } } },
    });
    return Array.from(
      new Set(rows.map((r) => r.candidate?.nationality).filter((n): n is string => !!n)),
    ).sort();
  }

  async findBatchWithCandidates(dieRequestBatchId: string) {
    const batchRow = await prisma.dieRequestBatch.findUnique({
      where: { id: dieRequestBatchId },
      select: {
        id: true,
        pcecRefNo: true,
        coverLetterIssueDate: true,
        coverLetterKey: true,
        requestLetterKey: true,
        documentKeys: true,
        issueDate: true,
        status: true,
        isApproved: true,
        approvedBy: true,
        createdAt: true,
      },
    });
    if (!batchRow) return null;

    const candidates = await prisma.dieRequestCandidate.findMany({
      where: { dieRequestBatchId, candidate: { isDeleted: false } },
      select: {
        id: true,
        dieRequestBatchId: true,
        candidateId: true,
        candidate: {
          select: {
            id: true,
            fullName: true,
            nicOrPassport: true,
            nationality: true,
            contractEndDate: true,
            entryType: true,
            countryOfResidence: true,
            designation: {
              select: { title: true },
            },
            pcecCoverLetterApproval: {
              select: {
                id: true,
                status: true,
                heldAt: true,
                resubmissionStatus: true,
                resubmissionReason: true,
                resubmissionRequestedAt: true,
                resubmissionNotes: true,
              },
            },
            documents: {
              where: { documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER },
              select: { id: true, isApproved: true, isHold: true, isRejected: true },
            },
            visaImmigration: {
              select: {
                id: true,
                candidateId: true,
                relationWithCandidate: true,
                passportNumber: true,
                passportFullName: true,
                passportNationality: true,
                passportPlaceIssued: true,
                passportDateIssued: true,
                passportDateExpiry: true,
                landingEndorsementType: true,
                landingEndorsementIssuedDate: true,
                residenceVisaNumber: true,
                residenceVisaExpiryDate: true,
                isLeVisaIssued: true,
                isEntryVisaIssued: true,
                isRvIssued: true,
                isPcecCleared: true,
                pcecReferenceNumber: true,
                departureCountry: true,
                embassy: { select: { country: true, addressLine1: true, addressLine2: true } },
              },
            },
          },
        },
      },
    });

    return {
      ...batchRow,
      requestLetterKey: batchRow.requestLetterKey ?? null,
      candidates: candidates.map((c) => ({
        id: c.id,
        dieRequestBatchId: c.dieRequestBatchId,
        candidateId: c.candidateId,
        candidate: c.candidate
          ? {
            ...c.candidate,
            visaImmigration: c.candidate.visaImmigration ?? [],
          }
          : null,
      })),
    };
  }

  /**
   * Returns names of candidates (or their dependents) in the batch who do not
   * yet have an approved PCEC_COVER_LETTER document.
   */
  async findCandidatesWithUnapprovedPcec(
    batchId: string,
  ): Promise<{ name: string; reason: string }[]> {
    // Collect all candidateIds in this batch
    const items = await prisma.dieRequestCandidate.findMany({
      where: { dieRequestBatchId: batchId, candidateId: { not: null } },
      select: { candidateId: true },
    });

    const candidateIds = items
      .map((i) => i.candidateId)
      .filter((id): id is string => id !== null);

    if (!candidateIds.length) return [];

    const missing: { name: string; reason: string }[] = [];

    // 1. Candidates without their own approved PCEC_COVER_LETTER
    const missingOwn = await prisma.candidate.findMany({
      where: {
        id: { in: candidateIds },
        isDeleted: false,
        NOT: {
          documents: {
            some: {
              documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
              visaImmigrationId: null,
              isApproved: true,
            },
          },
        },
      },
      select: { fullName: true },
    });

    for (const c of missingOwn) {
      missing.push({ name: c.fullName, reason: "PCEC cover letter not approved" });
    }

    // 2. Non-SELF visa immigration dependents without an approved PCEC_COVER_LETTER
    // const missingDependents = await prisma.candidateVisaImmigration.findMany({
    //   where: {
    //     candidateId: { in: candidateIds },
    //     relationWithCandidate: { not: "SELF" },
    //     NOT: {
    //       documents: {
    //         some: {
    //           documentType: DOCUMENT_TYPES.PCEC_COVER_LETTER,
    //           isApproved: true,
    //         },
    //       },
    //     },
    //   },
    //   select: { passportFullName: true, relationWithCandidate: true },
    // });

    // for (const dep of missingDependents) {
    //   const name = dep.passportFullName ?? dep.relationWithCandidate ?? "Dependent";
    //   missing.push({ name, reason: "Dependent PCEC cover letter not approved" });
    // }

    return missing;
  }

  async findOpenBatchWithCandidates() {
    const batch = await this.findOpenBatch();
    if (!batch) return null;

    const candidates = await prisma.$queryRaw<
      Array<{
        id: string;
        dieRequestBatchId: string;
        candidateId: string;
        candidate_id: string;
        candidate_fullName: string | null;
        candidate_nicOrPassport: string | null;
        candidate_nationality: string | null;
        candidate_contractEndDate: Date | null;
        designation_title: string | null;
      }>
    >`SELECT dc.id, dc."dieRequestBatchId", dc."candidateId",
              c.id as candidate_id, c."fullName" as candidate_fullName,
              c."nicOrPassport" as candidate_nicOrPassport, c."nationality" as candidate_nationality,
              c."contractEndDate" as candidate_contractEndDate, d.title as designation_title
       FROM "DieRequestCandidate" dc
       JOIN "Candidate" c ON c.id = dc."candidateId"
       LEFT JOIN "Designation" d ON d.id = c."designationId"
       WHERE dc."dieRequestBatchId" = ${batch.id}`;

    return {
      ...batch,
      requestLetterKey: null,
      candidates: candidates.map((c) => ({
        id: c.id,
        dieRequestBatchId: c.dieRequestBatchId,
        candidateId: c.candidateId,
        candidate: {
          id: c.candidate_id,
          fullName: c.candidate_fullName,
          nicOrPassport: c.candidate_nicOrPassport,
          nationality: c.candidate_nationality,
          contractEndDate: c.candidate_contractEndDate,
          designation: c.designation_title
            ? { title: c.designation_title }
            : null,
        },
      })),
    };
  }

  async approveDieBatch(batchId: string, approvedBy: string) {
    await prisma.$executeRaw`UPDATE "DieRequestBatch" SET "isApproved" = true, "approvedBy" = ${approvedBy}, status = 'CLOSED' WHERE id = ${batchId}`;
  }

  async updateRequestLetterKey(batchId: string, requestLetterKey: string) {
    // Use raw SQL - requestLetterKey column may not exist if migration not run
    await prisma.$executeRaw`UPDATE "DieRequestBatch" SET "requestLetterKey" = ${requestLetterKey} WHERE id = ${batchId}`;
  }

  async addCandidateToBatch(
    dieRequestBatchId: string,
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? (prisma as unknown as Prisma.TransactionClient);
    return client.dieRequestCandidate.create({
      data: {
        dieRequestBatchId,
        candidateId,
      },
    });
  }

  /**
   * Remove a candidate from the OPEN DIE batch(es) they are in (tx-safe).
   * Closed batches are left alone so their history is kept.
   */
  async removeCandidateFromOpenBatches(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = getPrismaClient(tx);
    await client.dieRequestCandidate.deleteMany({
      where: { candidateId, dieRequestBatch: { status: "OPEN" } },
    });
  }

  async removeEntryFromBatch(
    dieRequestBatchId: string,
    options: { candidateId?: string; employeeId?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const client = getPrismaClient(tx);
    const where: Prisma.DieRequestCandidateWhereInput = {
      dieRequestBatchId,
    };
    if (options.candidateId) where.candidateId = options.candidateId;
    if (options.employeeId) where.employeeId = options.employeeId;

    const res = await client.dieRequestCandidate.deleteMany({ where });
    return res.count;
  }

  async moveEntryBetweenBatches(
    sourceBatchId: string,
    targetBatchId: string,
    options: { candidateId?: string; employeeId?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const client = getPrismaClient(tx);
    const where: Prisma.DieRequestCandidateWhereInput = {
      dieRequestBatchId: sourceBatchId,
    };
    if (options.candidateId) where.candidateId = options.candidateId;
    if (options.employeeId) where.employeeId = options.employeeId;

    const res = await client.dieRequestCandidate.updateMany({
      where,
      data: { dieRequestBatchId: targetBatchId },
    });
    return res.count;
  }

  async findOpenDieBatches(batchType?: string) {
    return prisma.dieRequestBatch.findMany({
      where: {
        status: "OPEN",
        ...(batchType ? { batchType: batchType as any } : {}),
      },
      select: {
        id: true,
        pcecRefNo: true,
        batchType: true,
        coverLetterKey: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findBatchById(dieRequestBatchId: string) {
    return prisma.dieRequestBatch.findUnique({
      where: { id: dieRequestBatchId },
      select: {
        id: true,
        status: true,
        batchType: true,
        requestLetterKey: true,
        documentKeys: true,
      },
    });
  }

  async closeBatch(dieRequestBatchId: string) {
    return prisma.dieRequestBatch.update({
      where: { id: dieRequestBatchId },
      data: { status: "CLOSED" },
      select: { id: true, status: true },
    });
  }

  async countEmployeesInBatch(dieRequestBatchId: string) {
    return prisma.dieRequestCandidate.count({
      where: {
        dieRequestBatchId,
        employeeId: { not: null },
        employee: { isDeleted: false },
      },
    });
  }

  async getCandidateIdsInBatch(dieRequestBatchId: string): Promise<string[]> {
    const rows = await prisma.$queryRaw<Array<{ candidateId: string }>>`SELECT "candidateId" FROM "DieRequestCandidate" WHERE "dieRequestBatchId" = ${dieRequestBatchId}`;
    return rows.map((r) => r.candidateId);
  }

  async getDieBatchEmployees(
    batchId: string,
    page: number,
    limit: number,
    includeDependants = true,
  ) {
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      prisma.dieRequestCandidate.findMany({
        where: { dieRequestBatchId: batchId, employeeId: { not: null }, employee: { isDeleted: false } },
        skip,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              employeeId: true,
              fullName: true,
              nameWithInitials: true,
              nicOrPassport: true,
              nationality: true,
              isPassport: true,
              contactNumber: true,
              email: true,
              entryType: true,
              contractEndDate: true,
              isLeVisaIssued: true,
              hcuAppointmentConfirm: true,
              isHcuCleared: true,
              isPassportHandOvered: true,
              isPassportCollected: true,
              divisionCode: true,
              arrivalDateTime: true,
              visaImmigration: {
                // Without dependants, only the employee's own (SELF) record
                ...(!includeDependants && { where: { relationWithCandidate: "SELF" } }),
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportNumber: true,
                  passportFullName: true,
                  passportNationality: true,
                  passportPlaceIssued: true,
                  passportDateIssued: true,
                  passportDateExpiry: true,
                  landingEndorsementType: true,
                  landingEndorsementIssuedDate: true,
                  residenceVisaNumber: true,
                  residenceVisaExpiryDate: true,
                  isLeVisaIssued: true,
                  isEntryVisaIssued: true,
                  isRvIssued: true,
                  isPcecCleared: true,
                  pcecReferenceNumber: true,
                  healthCheckAppointment: true,
                  healthCheckAppointmentTime: true,
                  healthCheckResultStatus: true,
                  arrivalDateToSriLanka: true,
                  documents: {
                    select: {
                      id: true,
                      documentType: true,
                      isApproved: true,
                      uploadedAt: true,
                    },
                  },
                },
              },
              designation: {
                select: { title: true },
              },
              documents: {
                select: {
                  id: true,
                  documentType: true,
                  fileName: true,
                  fileKey: true,
                  uploadedAt: true,
                  isApproved: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.dieRequestCandidate.count({
        where: { dieRequestBatchId: batchId, employeeId: { not: null } },
      }),
    ]);

    return { items, totalCount };
  }

  async getEmployeeIdsInBatch(dieRequestBatchId: string): Promise<string[]> {
    const rows = await prisma.$queryRaw<Array<{ employeeId: string }>>`SELECT "employeeId" FROM "DieRequestCandidate" WHERE "dieRequestBatchId" = ${dieRequestBatchId} AND "employeeId" IS NOT NULL`;
    return rows.map((r) => r.employeeId);
  }

  async addEmployeesToBatch(
    dieRequestBatchId: string,
    employeeIds: string[],
  ): Promise<{ id: string }[]> {
    if (employeeIds.length === 0) return [];
    const result: { id: string }[] = [];
    for (const employeeId of employeeIds) {
      const rec = await prisma.dieRequestCandidate.create({
        data: { dieRequestBatchId, employeeId },
      });
      result.push({ id: rec.id });
    }
    return result;
  }

  async addCandidatesToBatch(
    dieRequestBatchId: string,
    candidateIds: string[],
  ): Promise<{ id: string }[]> {
    if (candidateIds.length === 0) return [];
    const result: { id: string }[] = [];
    for (const candidateId of candidateIds) {
      const id = crypto.randomUUID();
      await prisma.$executeRaw`INSERT INTO "DieRequestCandidate" ("id", "dieRequestBatchId", "candidateId", "createdAt") VALUES (${id}, ${dieRequestBatchId}, ${candidateId}, NOW())`;
      result.push({ id });
    }
    return result;
  }

  async getBatchType(batchId: string): Promise<string | null> {
    const rows = await prisma.$queryRaw<Array<{ batchType: string }>>`SELECT "batchType" FROM "DieRequestBatch" WHERE id = ${batchId}`;
    return rows[0]?.batchType ?? null;
  }

  async findBatchWithEmployees(dieRequestBatchId: string) {
    const batchRow = await prisma.dieRequestBatch.findUnique({
      where: { id: dieRequestBatchId },
      select: {
        id: true,
        batchType: true,
        pcecRefNo: true,
        coverLetterIssueDate: true,
        coverLetterKey: true,
        requestLetterKey: true,
        documentKeys: true,
        issueDate: true,
        status: true,
        isApproved: true,
        approvedBy: true,
        createdAt: true,
      },
    });
    if (!batchRow) return null;

    const entries = await prisma.dieRequestCandidate.findMany({
      where: { dieRequestBatchId, employeeId: { not: null }, employee: { isDeleted: false } },
      select: {
        id: true,
        dieRequestBatchId: true,
        employeeId: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            nicOrPassport: true,
            nationality: true,
            contractEndDate: true,
            entryType: true,
            countryOfResidence: true,
            designation: { select: { title: true } },
            visaImmigration: {
              select: {
                id: true,
                employeeId: true,
                relationWithCandidate: true,
                passportNumber: true,
                passportFullName: true,
                passportNationality: true,
                departureCountry: true,
                embassy: { select: { country: true, addressLine1: true, addressLine2: true } },
              },
            },
          },
        },
      },
    });

    return {
      ...batchRow,
      requestLetterKey: batchRow.requestLetterKey ?? null,
      employees: entries.map((c) => ({
        id: c.id,
        dieRequestBatchId: c.dieRequestBatchId,
        employeeId: c.employeeId!,
        employee: c.employee
          ? { ...c.employee, visaImmigration: c.employee.visaImmigration ?? [] }
          : null,
      })),
    };
  }

  /** Find the single open EMPLOYEE-type DIE batch, if any. */
  async findOpenEmployeeBatch() {
    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        batchType: string;
        pcecRefNo: string;
        status: string;
        isApproved: boolean;
        createdAt: Date;
      }>
    >`SELECT id, "batchType", "pcecRefNo", status, "isApproved", "createdAt"
       FROM "DieRequestBatch"
       WHERE status = 'OPEN' AND "batchType" = 'EMPLOYEE'
       ORDER BY "createdAt" DESC
       LIMIT 1`;
    return rows[0] ?? null;
  }

  /** Check if an employee already has a DieRequestCandidate entry. */
  async findEmployeeInDieBatch(employeeId: string) {
    return prisma.dieRequestCandidate.findFirst({
      where: { employeeId },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Add an employee to a DIE request batch. */
  async addEmployeeToBatch(dieRequestBatchId: string, employeeId: string) {
    return prisma.dieRequestCandidate.create({
      data: { dieRequestBatchId, employeeId },
    });
  }

  async getBatchCounts() {
    const counts = await prisma.$queryRaw<Array<{ status: string; count: bigint }>>`SELECT status, COUNT(*)::bigint as count FROM "DieRequestBatch" GROUP BY status`;

    const result = { total: 0, open: 0, closed: 0 };
    for (const c of counts) {
      const bcount = Number(c.count);
      result.total += bcount;
      if (c.status === "OPEN") result.open = bcount;
      if (c.status === "CLOSED") result.closed = bcount;
    }
    return result;
  }

  async findBatchByCandidateId(candidateId: string) {
    const item = await prisma.dieRequestCandidate.findFirst({
      where: {
        candidateId,
        dieRequestBatch: { batchType: { not: "DEPENDANT" } },
      },
      include: { dieRequestBatch: true },
      orderBy: { createdAt: "desc" },
    });
    return item?.dieRequestBatch ?? null;
  }

  /** The latest DIE batch status per candidate (own batches, not
   *  dependants'), for the given candidates — picked with a single
   *  DISTINCT ON query so Postgres does the "latest per candidate" work
   *  directly, with no intermediate row set materialized in Node. Used to
   *  batch-compute onboarding timeline stages for list-page stage filters. */
  async findLatestBatchItemsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.$queryRaw<
      Array<{ candidateId: string; status: string; isApproved: boolean }>
    >(Prisma.sql`
      SELECT DISTINCT ON (drc."candidateId")
        drc."candidateId" AS "candidateId",
        drb."status" AS "status",
        drb."isApproved" AS "isApproved"
      FROM "DieRequestCandidate" drc
      JOIN "DieRequestBatch" drb ON drb."id" = drc."dieRequestBatchId"
      WHERE drc."candidateId" IN (${Prisma.join(candidateIds)})
        AND drb."batchType" != 'DEPENDANT'
      ORDER BY drc."candidateId", drc."createdAt" DESC
    `);
  }
}
