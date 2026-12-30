import { prisma } from "../../../lib/prisma";
import { LEWorkOrderStatus, Prisma } from "../../../../prisma/generated/prisma/client";
import { withAdvisoryLock } from "../../../utils/advisoryLock";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

/** Employee fields needed to fill the Resident Visa Application form. */
export const RV_APPLICATION_EMPLOYEE_SELECT = {
                id: true,
                fullName: true,
                gender: true,
                dateOfBirth: true,
                nationality: true,
                countryOfResidence: true,
                placeOfBirth: true,
                email: true,
                contactNumber: true,
                basicSalary: true,
                contractEndDate: true,
                commencementDate: true,
                maritalStatus: true,
                permanentAddress: true,
                entryType: true,
                arrivalDateTime: true,
                documents: {
                  where: { documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP, visaImmigrationId: null },
                  orderBy: { uploadedAt: "desc" },
                  take: 1,
                  select: { uploadedAt: true },
                },
                visaImmigration: {
                  select: {
                    id: true,
                    relationWithCandidate: true,
                    passportNumber: true,
                    passportPlaceIssued: true,
                    passportDateIssued: true,
                    passportDateExpiry: true,
                    passportNationality: true,
                    passportFullName: true,
                    gender: true,
                    dateOfBirth: true,
                    applicantHeight: true,
                    identificationMarks: true,
                    residenceVisaApplicationType: true,
                    // Current RV: the "existing visa" for a passport re-stamp.
                    residenceVisaNumber: true,
                    residenceVisaIssuedDate: true,
                    residenceVisaExpiryDate: true,
                    previousResidenceVisas: {
                      orderBy: { createdAt: "desc" },
                      take: 1,
                      select: {
                        visaNumber: true,
                        issuedDate: true,
                        expiryDate: true,
                        passportNumber: true,
                        passportDateIssued: true,
                        passportDateExpiry: true,
                        passportPlaceIssued: true,
                      },
                    },
                    naturalizationDate: true,
                    naturalizationPlace: true,
                    formerNationality: true,
                    landingEndorsementIssuedDate: true,
                    // Section 22 for a re-stamp application
                    arrivalDateToSriLanka: true,
                    arrivalDateTime: true,
                    documents: {
                      where: { documentType: DOCUMENT_TYPES.ENTRY_VISA_EMBASSY_STAMP },
                      orderBy: { uploadedAt: "desc" },
                      take: 1,
                      select: { uploadedAt: true },
                    },
                    previousPassports: {
                      orderBy: { createdAt: "desc" },
                      take: 1,
                      select: {
                        passportNumber: true,
                        placeIssued: true,
                        dateIssued: true,
                        dateExpiry: true,
                        createdAt: true,
                      },
                    },
                  },
                },
              } satisfies Prisma.EmployeeSelect;

export type RvApplicationEmployee = Prisma.EmployeeGetPayload<{
  select: typeof RV_APPLICATION_EMPLOYEE_SELECT;
}>;

export class RvWorkOrderRepository {
  /**
   * Serializes the find-or-create-batch sequence for a given division/subdivision/day so
   * concurrent callers (bulk approvals, multiple managers) can't each see "no open batch"
   * at once and each mint their own single-item batch.
   */
  async withBatchLock<T>(lockKey: string, fn: (tx: any) => Promise<T>): Promise<T> {
    return withAdvisoryLock(lockKey, fn);
  }

  async findOpenWorkOrder(divisionId: string, subdivisionId: string) {
    return prisma.rvWorkOrder.findFirst({
      where: {
        divisionId,
        subdivisionId,
        status: "OPEN",
      },
    });
  }

  async createWorkOrder(data: {
    divisionId: string;
    subdivisionId: string;
    date: Date;
    description?: string;
  }) {
    return prisma.rvWorkOrder.create({
      data: {
        divisionId: data.divisionId,
        subdivisionId: data.subdivisionId,
        date: data.date,
        description: data.description,
        status: LEWorkOrderStatus.OPEN,
      },
    });
  }

  async closeWorkOrder(workOrderId: string) {
    return prisma.rvWorkOrder.update({
      where: { id: workOrderId },
      data: { status: "CLOSED" },
    });
  }

  async findOpenBatchForSubdivision(
    divisionId: string,
    subdivisionId: string,
    today: Date,
    batchType: "EMPLOYEE" | "DEPENDANT" = "EMPLOYEE",
    purpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING",
    tx: any = prisma,
  ) {
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    return tx.rvBatch.findFirst({
      where: {
        divisionId,
        subdivisionId,
        status: "OPEN",
        batchType,
        purpose,
        batchDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createBatch(
    data: {
      divisionId: string;
      subdivisionId: string;
      rvWorkOrderId: string;
      batchNo: string;
      batchDate: Date;
      createdBy: string;
      batchType?: "EMPLOYEE" | "DEPENDANT";
      purpose?: "ONBOARDING" | "RENEWAL";
    },
    tx: any = prisma,
  ) {
    return tx.rvBatch.create({
      data: {
        divisionId: data.divisionId,
        subdivisionId: data.subdivisionId,
        rvWorkOrderId: data.rvWorkOrderId,
        batchNo: data.batchNo,
        batchDate: data.batchDate,
        status: "OPEN",
        createdBy: data.createdBy,
        ...(data.batchType && { batchType: data.batchType }),
        ...(data.purpose && { purpose: data.purpose }),
      },
    });
  }

  /**
   * Check if an employee is already in an OPEN dependant RV batch of this
   * purpose. An employee can be in several over time (e.g. onboarding and
   * later RV renewal), so only an open batch of the same kind is a duplicate.
   */
  async findEmployeeInOpenDependantBatch(
    employeeId: string,
    purpose: "ONBOARDING" | "RENEWAL",
  ) {
    return prisma.rvBatchItem.findFirst({
      where: {
        employeeId,
        batch: { status: "OPEN", batchType: "DEPENDANT", purpose },
      },
      include: { batch: { select: { batchNo: true } } },
    });
  }

  async addEmployeeToBatch(
    data: {
      batchId: string;
      employeeId: string;
      amount: number;
      glCode: string;
    },
    tx: any = prisma,
  ) {
    return tx.rvBatchItem.create({
      data: {
        batchId: data.batchId,
        employeeId: data.employeeId,
        amount: data.amount,
        glCode: data.glCode,
      },
    });
  }

  async getLastBatch(tx: any = prisma) {
    return tx.rvBatch.findFirst({
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async closeBatch(batchId: string) {
    return prisma.rvBatch.update({
      where: { id: batchId },
      data: { status: "CLOSED" },
    });
  }

  async getBatches(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) {
    const { page = 1, limit = 10, search, status } = params ?? {};
    const skip = (page - 1) * limit;

    const where: Prisma.RvBatchWhereInput = {};
    if (status && status !== "all") {
      where.status = status as "OPEN" | "CLOSED";
    }
    if (search) {
      where.batchNo = { contains: search, mode: "insensitive" };
    }

    const [batches, totalCount] = await Promise.all([
      prisma.rvBatch.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          _count: {
            select: {
              items: {
                where: { employee: { isDeleted: false } },
              },
            },
          },
          division: true,
          subdivision: true,
        },
      }),
      prisma.rvBatch.count({ where }),
    ]);

    return { batches, totalCount };
  }

  async getBatchById(batchId: string) {
    return prisma.rvBatch.findUnique({
      where: { id: batchId },
      select: { id: true, batchType: true, status: true, purpose: true },
    });
  }

  /** Employees (not deleted) with the fields for the RV application form. */
  async findEmployeesForRvApplication(employeeIds: string[]) {
    if (employeeIds.length === 0) return [];
    return prisma.employee.findMany({
      where: { id: { in: employeeIds }, isDeleted: false },
      select: RV_APPLICATION_EMPLOYEE_SELECT,
    });
  }

  /**
   * Visa immigration rows (employee + dependants) with their latest passport
   * change (see getPassportChangedAt).
   */
  async findPassportChangeDatesByEmployeeIds(employeeIds: string[]) {
    if (employeeIds.length === 0) return [];
    return prisma.employeeVisaImmigration.findMany({
      where: { employeeId: { in: employeeIds } },
      select: {
        id: true,
        employeeId: true,
        relationWithCandidate: true,
        previousPassports: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
  }

  async getRvBatchEmployees(batchId: string, page: number, limit: number, batchType?: string) {
    const skip = (page - 1) * limit;
    const includeDependants = batchType !== "EMPLOYEE";

    const [items, totalCount] = await Promise.all([
      prisma.rvBatchItem.findMany({
        where: { batchId, employee: { isDeleted: false } },
        skip,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              candidateId: true,
              employeeId: true,
              employeeNo: true,
              fullName: true,
              nameWithInitials: true,
              nicOrPassport: true,
              nationality: true,
              contactNumber: true,
              email: true,
              entryType: true,
              commencementDate: true,
              contractEndDate: true,
              designation: {
                select: { title: true },
              },
              isPassportCollected: true,
              isPassportHandOvered: true,
              documents: {
                where: {
                  documentType: DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
                  visaImmigrationId: null,
                },
                select: { fileKey: true, contractEndDate: true, uploadedAt: true },
              },
              ...(includeDependants && {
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
                    documents: {
                      where: { documentType: DOCUMENT_TYPES.DEPENDENT_RV_APPLICATION },
                      select: { fileKey: true, contractEndDate: true, uploadedAt: true },
                    },
                  },
                },
              }),
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.rvBatchItem.count({ where: { batchId, employee: { isDeleted: false } } }),
    ]);

    return { items, totalCount };
  }

  async findBatchByEmployeeId(employeeId: string) {
    const batchItem = await prisma.rvBatchItem.findFirst({
      where: { employeeId },
      include: {
        batch: {
          include: { pettyCash: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return batchItem?.batch ?? null;
  }

  // RV batches are keyed by employeeId, and an employee's id is the same
  // as the candidate id they onboarded from.
  async findBatchByCandidateId(candidateId: string) {
    const batchItem = await prisma.rvBatchItem.findFirst({
      where: {
        employeeId: candidateId,
        batch: { batchType: { not: "DEPENDANT" } },
      },
      include: { batch: { include: { pettyCash: true } } },
      orderBy: { createdAt: "desc" },
    });
    return batchItem?.batch ?? null;
  }

  /** The latest RV petty-cash status per candidate (own batches, not
   *  dependants' — keyed by employeeId, since an employee's id is the same
   *  as the candidate id they onboarded from), for the given candidates —
   *  picked with a single DISTINCT ON query so Postgres does the "latest
   *  per candidate" work directly, with no intermediate row set
   *  materialized in Node. Used to batch-compute onboarding timeline stages
   *  for list-page stage filters. */
  async findLatestBatchItemsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.$queryRaw<
      Array<{ employeeId: string; pettyCashStatus: string | null; pettyCashIssuedAt: Date | null }>
    >(Prisma.sql`
      SELECT DISTINCT ON (ri."employeeId")
        ri."employeeId" AS "employeeId",
        pc."status" AS "pettyCashStatus",
        pc."issuedAt" AS "pettyCashIssuedAt"
      FROM "RvBatchItem" ri
      JOIN "RvBatch" rb ON rb."id" = ri."batchId"
      LEFT JOIN "PettyCash" pc ON pc."id" = rb."pettyCashId"
      WHERE ri."employeeId" IN (${Prisma.join(candidateIds)})
        AND rb."batchType" != 'DEPENDANT'
      ORDER BY ri."employeeId", ri."createdAt" DESC
    `);
  }

  async countBatchEmployeeWithPaymentSlip(batchId: string) {
    const [total, withSlip] = await Promise.all([
      prisma.rvBatchItem.count({ where: { batchId } }),
      prisma.rvBatchItem.count({
        where: {
          batchId,
          employee: {
            documents: {
              some: { documentType: "RV-PAY-SLIP", visaImmigrationId: null },
            },
            isDeleted: false
          },
        },
      }),
    ]);
    return { total, withSlip };
  }

  async getRvBatchInfo() {
    const [total, open, closed] = await Promise.all([
      prisma.rvBatch.count(),
      prisma.rvBatch.count({ where: { status: "OPEN" } }),
      prisma.rvBatch.count({ where: { status: "CLOSED" } }),
    ]);

    return { total, open, closed };
  }
}
