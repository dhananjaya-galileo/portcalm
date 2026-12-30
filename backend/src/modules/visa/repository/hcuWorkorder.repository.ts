import { prisma } from "../../../lib/prisma";
import {
  LEWorkOrderStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { withAdvisoryLock } from "../../../utils/advisoryLock";

export class HcuWorkOrderRepository {
  /**
   * Serializes the find-or-create-batch sequence for a given division/subdivision/day so
   * concurrent callers (bulk approvals, multiple managers) can't each see "no open batch"
   * at once and each mint their own single-item batch.
   */
  async withBatchLock<T>(lockKey: string, fn: (tx: any) => Promise<T>): Promise<T> {
    return withAdvisoryLock(lockKey, fn);
  }

  async findOpenWorkOrder(divisionId: string, subDivisionId: string | null) {
    return prisma.hcuWorkOrder.findFirst({
      where: {
        divisionId,
        subDivisionId,
        status: "OPEN",
      },
    });
  }

  async createWorkOrder(data: {
    divisionId: string;
    subDivisionId: string | null;
    date: Date;
    description?: string;
  }) {
    return prisma.hcuWorkOrder.create({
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
    return prisma.hcuWorkOrder.update({
      where: { id: workOrderId },
      data: { status: "CLOSED" },
    });
  }

  async findOpenBatchForSubDivision(
    divisionId: string,
    subDivisionId: string | null,
    today: Date,
    batchType: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
    purpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING",
    tx: any = prisma,
  ) {
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);
    return tx.hcuBatch.findFirst({
      where: {
        divisionId,
        subDivisionId,
        status: "OPEN",
        batchType,
        purpose,
        batchDate: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createBatch(
    data: {
      divisionId: string;
      subDivisionId: string | null;
      hcuWorkOrderId: string;
      batchNo: string;
      batchDate: Date;
      createdBy: string;
      batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
      purpose?: "ONBOARDING" | "RENEWAL";
    },
    tx: any = prisma,
  ) {
    return tx.hcuBatch.create({
      data: {
        divisionId: data.divisionId,
        subDivisionId: data.subDivisionId,
        hcuWorkOrderId: data.hcuWorkOrderId,
        batchNo: data.batchNo,
        batchDate: data.batchDate,
        status: "OPEN",
        createdBy: data.createdBy,
        ...(data.batchType && { batchType: data.batchType }),
        ...(data.purpose && { purpose: data.purpose }),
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
    return tx.hcuBatchItem.create({
      data: {
        batchId: data.batchId,
        candidateId: data.candidateId,
        amount: data.amount,
        glCode: data.glCode,
      },
    });
  }

  async findCandidateInBatch(batchId: string, candidateId: string, tx: any = prisma) {
    return tx.hcuBatchItem.findFirst({ where: { batchId, candidateId } });
  }

  /** The candidate's onboarding HCU batch item in any batch (open or closed), if one exists. */
  async findCandidateBatchItem(candidateId: string, tx: any = prisma) {
    return tx.hcuBatchItem.findFirst({
      where: {
        candidateId,
        batch: { batchType: "CANDIDATE", purpose: "ONBOARDING" },
      },
      include: { batch: { select: { batchNo: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  async findEmployeeInBatch(employeeId: string) {
    return prisma.hcuBatchItem.findFirst({
      where: { employeeId },
      orderBy: { createdAt: "desc" },
    });
  }
  /**
   * Check if an employee is already in an OPEN HCU batch of this type/purpose.
   * An employee can be in several HCU batches over time (e.g. onboarding and
   * later RV renewal), so only an open batch of the same kind is a duplicate.
   */
  async findEmployeeInOpenBatch(
    employeeId: string,
    batchType: "EMPLOYEE" | "DEPENDANT",
    purpose?: "ONBOARDING" | "RENEWAL",
    tx: any = prisma,
  ) {
    return tx.hcuBatchItem.findFirst({
      where: {
        employeeId,
        batch: { status: "OPEN", batchType, purpose },
      },
      include: { batch: { select: { batchNo: true } } },
    });
  }

  /** Number of this employee's dependants whose HCU slot is not yet confirmed. */
  async countUnconfirmedDependants(employeeId: string, tx: any = prisma) {
    return tx.employeeVisaImmigration.count({
      where: {
        employeeId,
        relationWithCandidate: { not: "SELF" },
        OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }],
      },
    });
  }

  async getEmployeeHcuBatchPurpose(employeeId: string) {
    const item = await prisma.hcuBatchItem.findFirst({
      where: { employeeId },
      orderBy: { createdAt: "desc" },
      include: { batch: { select: { purpose: true } } },
    });
    return item?.batch.purpose ?? null;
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
    return tx.hcuBatchItem.create({
      data: {
        batchId: data.batchId,
        employeeId: data.employeeId,
        amount: data.amount,
        glCode: data.glCode,
      },
    });
  }

  async getLastBatch(tx: any = prisma) {
    return tx.hcuBatch.findFirst({
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async closeBatch(batchId: string) {
    return prisma.hcuBatch.update({
      where: { id: batchId },
      data: { status: "CLOSED" },
    });
  }

  async getBatchWithItems(batchId: string) {
    return prisma.hcuBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: {
            OR: [
              { candidate: { isDeleted: false } },
              { employee: { isDeleted: false } },
            ],
          },
          select: {
            amount: true,
            candidate: {
              select: {
                visaImmigration: {
                  select: { relationWithCandidate: true },
                },
              },
            },
            employee: {
              select: {
                visaImmigration: {
                  select: { relationWithCandidate: true },
                },
              },
            },
          },
        },
      },
    });
  }

  async getHcuBatchDependants(batchId: string, page: number, limit: number, search?: string) {
    const skip = (page - 1) * limit;
    const where: Prisma.EmployeeVisaImmigrationWhereInput = {
      employee: {
        HcuBatchItem: { some: { batchId } },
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
            },
          },
        },
      }),
      prisma.employeeVisaImmigration.count({ where }),
    ]);

    return { items, totalCount };
  }

  async closeWithPettyCash(
    batchId: string,
    pettyCashId: string,
    totalAmount: number,
  ) {
    return prisma.hcuBatch.update({
      where: { id: batchId },
      data: {
        status: "CLOSED",
        pettyCashId,
        totalAmount,
      },
    });
  }

  async getBatches() {
    return prisma.hcuBatch.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        _count: { select: { items: true } },
        division: true,
        subDivision: true,
      },
    });
  }

  async getBatchesPaginated(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: "all" | "OPEN" | "CLOSED";
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.max(1, Math.min(100, params?.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params?.search?.trim().toLowerCase();
    const status = params?.status ?? "all";

    const where: Record<string, unknown> = {};
    if (status !== "all") {
      (where as { status?: string }).status = status;
    }
    if (search) {
      const orConditions: Array<Record<string, unknown>> = [
        { batchNo: { contains: search, mode: "insensitive" } },
      ];
      // status is enum - only supports equals, not contains. Match exact enum if search term matches
      const statusUpper = search.toUpperCase();
      if (statusUpper === "OPEN" || statusUpper === "CLOSED") {
        orConditions.push({ status: statusUpper });
      }
      (where as { OR?: Array<Record<string, unknown>> }).OR = orConditions;
    }

    const [batches, totalCount] = await Promise.all([
      prisma.hcuBatch.findMany({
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
                    { employee: { isDeleted: false } },
                  ],
                },
              },
            }
          },
          division: true,
          subDivision: true,
        },
      }),
      prisma.hcuBatch.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    return { batches, totalCount, totalPages };
  }

  async getHcuBatchCandidates(batchId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      prisma.hcuBatchItem.findMany({
        where: { batchId, candidate: { isDeleted: false } },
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
              divisionCode: true,
              subdivisionCode: true,
              isHcuCleared: true,
              hcuAppointmentConfirm: true,
              isPassportHandOvered: true,
              arrivalDateTime: true,
              flightNumber: true,
              departureDateTime: true,
              departureLocation: true,
              arrivalLocation: true,
              designation: {
                select: { title: true },
              },
              documents: {
                select: {
                  documentType: true,
                  isApproved: true,
                  fileKey: true,
                  uploadedAt: true,
                },
                orderBy: { uploadedAt: "desc" as const },
              },
              visaImmigration: {
                where: { relationWithCandidate: "SELF" as const },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  healthCheckAppointment: true,
                  healthCheckAppointmentTime: true,
                  hcuBookedAppointmentTime: true,
                  healthCheckResultStatus: true,
                  arrivalDateToSriLanka: true,
                  isHcuCleared: true,
                  hcuAppointmentConfirm: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.hcuBatchItem.count({ where: { batchId, candidate: { isDeleted: false } } }),
    ]);

    return { items, totalCount };
  }

  private candidateSelect = {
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
    divisionCode: true,
    subdivisionCode: true,
    isHcuCleared: true,
    hcuAppointmentConfirm: true,
    isPassportHandOvered: true,
    arrivalDateTime: true,
    flightNumber: true,
    departureDateTime: true,
    departureLocation: true,
    arrivalLocation: true,
    designation: { select: { title: true } },
    documents: {
      select: {
        documentType: true,
        isApproved: true,
        fileKey: true,
        visaImmigrationId: true,
        uploadedAt: true,
      },
      orderBy: { uploadedAt: "desc" as const },
    },
    visaImmigration: {
      where: { relationWithCandidate: "SELF" as const },
      select: {
        id: true,
        relationWithCandidate: true,
        healthCheckAppointment: true,
        healthCheckAppointmentTime: true,
        hcuBookedAppointmentTime: true,
        healthCheckResultStatus: true,
        arrivalDateToSriLanka: true,
        isHcuCleared: true,
        hcuAppointmentConfirm: true,
      },
    },
  };

  /** Get batch candidates with optional division-ER filter, search, status, and pagination */
  async getHcuBatchCandidatesFiltered(
    batchId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
      divisionErOnly?: boolean;
      subdivisionCodes?: string[];
    } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim().toLowerCase();
    const statusFilter = params.statusFilter ?? "all";
    const divisionErOnly = params.divisionErOnly ?? false;

    const candidateAnd: Prisma.CandidateWhereInput[] = [];

    if (params.subdivisionCodes && params.subdivisionCodes.length > 0) {
      candidateAnd.push({ subdivisionCode: { in: params.subdivisionCodes }, isDeleted: false } as Prisma.CandidateWhereInput);
    }

    if (divisionErOnly) {
      candidateAnd.push(
        {
          visaImmigration: {
            some: { healthCheckAppointment: { not: null } },
          },
        },
        {
          OR: [
            { arrivalDateTime: { not: null } },
            {
              visaImmigration: {
                some: { arrivalDateToSriLanka: { not: null } },
              },
            },
          ],
        },
      );
    }

    if (search) {
      candidateAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { divisionCode: { contains: search, mode: "insensitive" } },
        ],
      } as Prisma.CandidateWhereInput);
    }

    if (statusFilter === "pending") {
      candidateAnd.push(
        {
          OR: [
            { hcuAppointmentConfirm: false },
            { hcuAppointmentConfirm: null },
          ],
        } as Prisma.CandidateWhereInput,
        {
          OR: [{ isHcuCleared: false }, { isHcuCleared: null }],
        } as Prisma.CandidateWhereInput,
      );
    } else if (statusFilter === "booked") {
      candidateAnd.push(
        { hcuAppointmentConfirm: true } as Prisma.CandidateWhereInput,
        { isHcuCleared: false } as Prisma.CandidateWhereInput,
      );
    } else if (statusFilter === "hcu-cleared") {
      candidateAnd.push({ isHcuCleared: true } as Prisma.CandidateWhereInput);
    }

    const where: Prisma.HcuBatchItemWhereInput = {
      batchId,
      candidate: { AND: candidateAnd, isDeleted: false },
    };

    const [items, totalCount] = await Promise.all([
      prisma.hcuBatchItem.findMany({
        where: { ...where, candidate: { isDeleted: false } },
        skip,
        take: limit,
        include: {
          candidate: {
            select: this.candidateSelect,
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.hcuBatchItem.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    return { items, totalCount, totalPages };
  }

  /** Get status counts for an HCU batch (pending, booked, hcu-cleared) – used for status overview */
  async getHcuBatchStatusCounts(
    batchId: string,
    params: { search?: string; divisionErOnly?: boolean } = {},
  ) {
    const search = params.search?.trim().toLowerCase();
    const divisionErOnly = params.divisionErOnly ?? false;

    const baseAnd: Prisma.CandidateWhereInput[] = [];
    if (divisionErOnly) {
      baseAnd.push(
        {
          visaImmigration: {
            some: { healthCheckAppointment: { not: null } },
          },
        },
        {
          OR: [
            { arrivalDateTime: { not: null } },
            {
              visaImmigration: {
                some: { arrivalDateToSriLanka: { not: null } },
              },
            },
          ],
        },
      );
    }
    if (search) {
      baseAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { divisionCode: { contains: search, mode: "insensitive" } },
        ],
      } as Prisma.CandidateWhereInput);
    }

    const pendingWhere: Prisma.HcuBatchItemWhereInput = {
      batchId,
      candidate: {
        AND: [
          ...baseAnd,
          {
            OR: [
              { hcuAppointmentConfirm: false },
              { hcuAppointmentConfirm: null },
            ],
          },
          { OR: [{ isHcuCleared: false }, { isHcuCleared: null }] },
        ],
        isDeleted: false,
      },
    };
    const bookedWhere: Prisma.HcuBatchItemWhereInput = {
      batchId,
      candidate: {
        AND: [
          ...baseAnd,
          { hcuAppointmentConfirm: true },
          { OR: [{ isHcuCleared: false }, { isHcuCleared: null }] },
        ],
        isDeleted: false,
      },
    };
    const hcuClearedWhere: Prisma.HcuBatchItemWhereInput = {
      batchId,
      candidate: {
        AND: [...baseAnd, { isHcuCleared: true }],
        isDeleted: false,
      },
    };

    const [pending, booked, hcuCleared] = await Promise.all([
      prisma.hcuBatchItem.count({ where: pendingWhere }),
      prisma.hcuBatchItem.count({ where: bookedWhere }),
      prisma.hcuBatchItem.count({ where: hcuClearedWhere }),
    ]);

    return { pending, booked, hcuCleared };
  }

  /** Passport acknowledgement: isHcuCleared candidates with search + status (pending/ready/collected) */
  async getPassportAcknowledgementCandidatesFiltered(
    batchId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "ready" | "collected";
    } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim().toLowerCase();
    const statusFilter = params.statusFilter ?? "all";

    const hasRvDocs = {
      AND: [
        { documents: { some: { documentType: DOCUMENT_TYPES.RV_STAMP } } },
        {
          documents: { some: { documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP } },
        },
      ],
    } as Prisma.CandidateWhereInput;

    const candidateAnd: Prisma.CandidateWhereInput[] = [];

    if (search) {
      candidateAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
        ],
      } as Prisma.CandidateWhereInput);
    }

    if (statusFilter === "pending") {
      candidateAnd.push({ isPassportHandOvered: false });
      candidateAnd.push({ NOT: hasRvDocs });
    } else if (statusFilter === "ready") {
      candidateAnd.push({ isPassportHandOvered: false });
      candidateAnd.push(hasRvDocs);
    } else if (statusFilter === "collected") {
      candidateAnd.push({ isPassportHandOvered: true });
    }

    const where: Prisma.HcuBatchItemWhereInput = {
      batchId,
      candidate: { AND: candidateAnd, isDeleted: false },
    };

    const [items, totalCount] = await Promise.all([
      prisma.hcuBatchItem.findMany({
        where,
        skip,
        take: limit,
        include: {
          candidate: {
            select: this.candidateSelect,
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.hcuBatchItem.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    return { items, totalCount, totalPages };
  }

  async getBatchById(batchId: string) {
    return prisma.hcuBatch.findUnique({
      where: { id: batchId },
      select: { id: true, batchType: true, status: true, purpose: true },
    });
  }

  async getBatchesByDivisionCodes(
    divisionCodes: string[],
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      status?: "all" | "OPEN" | "CLOSED";
    },
    subdivisionCodes?: string[],
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.max(1, Math.min(100, params?.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params?.search?.trim().toLowerCase();
    const status = params?.status ?? "all";

    const subdivisionItemFilter: Prisma.HcuBatchItemWhereInput | undefined =
      subdivisionCodes && subdivisionCodes.length > 0
        ? {
          OR: [
            { candidate: { subdivisionCode: { in: subdivisionCodes }, isDeleted: false } },
            { employee: { subdivisionCode: { in: subdivisionCodes }, isDeleted: false } },
          ],
        }
        : undefined;

    const where: Prisma.HcuBatchWhereInput = {
      division: { productCode: { in: divisionCodes } },
      ...(subdivisionItemFilter ? { items: { some: subdivisionItemFilter } } : {}),
    };

    if (status !== "all") {
      where.status = status;
    }

    if (search) {
      where.batchNo = { contains: search, mode: "insensitive" };
    }

    const [batches, totalCount] = await Promise.all([
      prisma.hcuBatch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              items: subdivisionItemFilter ? { where: subdivisionItemFilter } : true,
            },
          },
          division: true,
          subDivision: true,
        },
      }),
      prisma.hcuBatch.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    return { batches, totalCount, totalPages };
  }

  async getHcuBatchEmployeesFiltered(
    batchId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
      subdivisionCodes?: string[];
    } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim().toLowerCase();
    const statusFilter = params.statusFilter ?? "all";

    const employeeAnd: Prisma.EmployeeWhereInput[] = [];

    if (params.subdivisionCodes && params.subdivisionCodes.length > 0) {
      employeeAnd.push({ subdivisionCode: { in: params.subdivisionCodes } });
    }

    if (search) {
      employeeAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { divisionCode: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    if (statusFilter === "pending") {
      employeeAnd.push(
        {
          OR: [
            { hcuAppointmentConfirm: false },
            { hcuAppointmentConfirm: null },
          ],
        },
        { OR: [{ isHcuCleared: false }, { isHcuCleared: null }] },
      );
    } else if (statusFilter === "booked") {
      employeeAnd.push(
        { hcuAppointmentConfirm: true },
        { isHcuCleared: false },
      );
    } else if (statusFilter === "hcu-cleared") {
      employeeAnd.push({ isHcuCleared: true });
    }

    const where: Prisma.HcuBatchItemWhereInput = {
      batchId,
      employeeId: { not: null },
      ...(employeeAnd.length > 0 ? { employee: { AND: employeeAnd } } : {}),
      employee: { isDeleted: false },
    };

    const employeeSelect = {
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
      divisionCode: true,
      subdivisionCode: true,
      isHcuCleared: true,
      hcuAppointmentConfirm: true,
      designation: { select: { title: true } },
    };

    const [items, totalCount] = await Promise.all([
      prisma.hcuBatchItem.findMany({
        where,
        skip,
        take: limit,
        include: { employee: { select: employeeSelect } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.hcuBatchItem.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    return { items, totalCount, totalPages };
  }

  async getHcuBatchEmployeeStatusCounts(
    batchId: string,
    params: { search?: string } = {},
  ) {
    const search = params.search?.trim().toLowerCase();
    const baseAnd: Prisma.EmployeeWhereInput[] = [];
    if (search) {
      baseAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { divisionCode: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const baseWhere = { batchId, employeeId: { not: null } };

    const [pending, booked, hcuCleared] = await Promise.all([
      prisma.hcuBatchItem.count({
        where: {
          ...baseWhere,
          employee: {
            AND: [
              ...baseAnd,
              {
                OR: [
                  { hcuAppointmentConfirm: false },
                  { hcuAppointmentConfirm: null },
                ],
              },
              { OR: [{ isHcuCleared: false }, { isHcuCleared: null }] },
            ],
            isDeleted: false,
          },
        },
      }),
      prisma.hcuBatchItem.count({
        where: {
          ...baseWhere,
          employee: {
            AND: [
              ...baseAnd,
              { hcuAppointmentConfirm: true },
              { isHcuCleared: false },
            ],
          },
        },
      }),
      prisma.hcuBatchItem.count({
        where: {
          ...baseWhere,
          employee: { AND: [...baseAnd, { isHcuCleared: true }] },
        },
      }),
    ]);

    return { pending, booked, hcuCleared };
  }

  async getHcuBatchEmployeesWithDocCheck(
    batchId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
    } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim().toLowerCase();
    const statusFilter = params.statusFilter ?? "all";

    const employeeAnd: Prisma.EmployeeWhereInput[] = [];

    if (search) {
      employeeAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
          { divisionCode: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.HcuBatchItemWhereInput = {
      batchId,
      employeeId: { not: null },
      ...(employeeAnd.length > 0 ? { employee: { AND: employeeAnd } } : {}),
      employee: { isDeleted: false },
    };

    const [items, totalCount] = await Promise.all([
      prisma.hcuBatchItem.findMany({
        where,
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
              contactNumber: true,
              email: true,
              entryType: true,
              contractEndDate: true,
              divisionCode: true,
              subdivisionCode: true,
              isHcuCleared: true,
              arrivalDateTime: true,
              hcuAppointmentConfirm: true,
              designation: { select: { title: true } },
              visaImmigration: {
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  passportNationality: true,
                  healthCheckAppointment: true,
                  healthCheckAppointmentTime: true,
                  hcuBookedAppointmentTime: true,
                  healthCheckResultStatus: true,
                  arrivalDateToSriLanka: true,
                  arrivalDateTime: true,
                  flightNumber: true,
                  isHcuCleared: true,
                  hcuAppointmentConfirm: true,
                  documents: {
                    where: {
                      documentType: {
                        in: [
                          DOCUMENT_TYPES.HEALTH_CHECK_BOOKING,
                          DOCUMENT_TYPES.HCU_PASSED_REPORT,
                        ],
                      },
                    },
                    select: { id: true, documentType: true, fileKey: true },
                    orderBy: { uploadedAt: "desc" as const },
                  },
                },
              },
              documents: {
                where: {
                  documentType: {
                    in: [
                      DOCUMENT_TYPES.HEALTH_CHECK_BOOKING,
                      DOCUMENT_TYPES.HCU_PASSED_REPORT,
                      DOCUMENT_TYPES.RV_STAMP,
                      DOCUMENT_TYPES.RV_PAYMENT_SLIP,
                    ],
                  },
                },
                select: {
                  id: true,
                  documentType: true,
                  contractEndDate: true,
                  fileKey: true,
                },
                orderBy: { uploadedAt: "desc" as const },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.hcuBatchItem.count({ where }),
    ]);

    // Compute isHcuCleared from document matching contractEndDate
    const enriched = items.map((item) => {
      const emp = item.employee;
      if (!emp) return { ...item, isHcuDocCleared: false };
      const doc = emp.documents?.[0] ?? null;
      const isHcuDocCleared =
        !!doc &&
        !!doc.contractEndDate &&
        !!emp.contractEndDate &&
        new Date(doc.contractEndDate).getTime() ===
        new Date(emp.contractEndDate).getTime();
      return { ...item, employee: { ...emp, isHcuDocCleared } };
    });

    // Apply statusFilter post-compute (on isHcuDocCleared)
    const filtered =
      statusFilter === "all"
        ? enriched
        : enriched.filter((item) => {
          const emp = item.employee as (typeof enriched)[0]["employee"] & {
            isHcuDocCleared?: boolean;
            hcuAppointmentConfirm?: boolean | null;
          };
          if (!emp) return false;
          const cleared = emp.isHcuDocCleared ?? false;
          const booked = !!(
            emp as typeof emp & { hcuAppointmentConfirm?: boolean | null }
          ).hcuAppointmentConfirm;
          if (statusFilter === "hcu-cleared") return cleared;
          if (statusFilter === "booked") return booked && !cleared;
          if (statusFilter === "pending") return !booked && !cleared;
          return true;
        });

    const totalPages = Math.ceil(totalCount / limit);

    // Status counts (from ALL items in batch, ignoring search/statusFilter for counts)
    const allItems = await prisma.hcuBatchItem.findMany({
      where: { batchId, employeeId: { not: null }, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            contractEndDate: true,
            hcuAppointmentConfirm: true,
            documents: {
              where: { documentType: DOCUMENT_TYPES.HCU_PASSED_REPORT },
              select: { contractEndDate: true },
              orderBy: { uploadedAt: "desc" as const },
              take: 1,
            },
          },
        },
      },
    });

    let pendingCount = 0,
      bookedCount = 0,
      clearedCount = 0;
    for (const it of allItems) {
      const emp = it.employee;
      if (!emp) continue;
      const doc = emp.documents?.[0] ?? null;
      const cleared =
        !!doc &&
        !!doc.contractEndDate &&
        !!emp.contractEndDate &&
        new Date(doc.contractEndDate).getTime() ===
        new Date(emp.contractEndDate).getTime();
      const booked = !!emp.hcuAppointmentConfirm;
      if (cleared) clearedCount++;
      else if (booked) bookedCount++;
      else pendingCount++;
    }

    return {
      items: filtered,
      totalCount,
      totalPages,
      statusCounts: {
        pending: pendingCount,
        booked: bookedCount,
        hcuCleared: clearedCount,
      },
    };
  }

  async getPassportAcknowledgementEmployeesFiltered(
    batchId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "ready" | "collected";
    } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const skip = (page - 1) * limit;
    const search = params.search?.trim().toLowerCase();
    const statusFilter = params.statusFilter ?? "all";

    const batch = await prisma.hcuBatch.findUnique({
      where: { id: batchId },
      select: { batchType: true },
    });
    if (batch?.batchType === "DEPENDANT") {
      const result = await this.getPassportAcknowledgementDependantsFiltered(batchId, {
        page,
        limit,
        search: params.search,
        statusFilter,
      });
      return { ...result, isDependantView: true as const };
    }

    const hasRvDocs = {
      AND: [
        { documents: { some: { documentType: DOCUMENT_TYPES.RV_STAMP } } },
        {
          documents: { some: { documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP } },
        },
      ],
    } as Prisma.EmployeeWhereInput;

    const employeeAnd: Prisma.EmployeeWhereInput[] = [{ isHcuCleared: true }];

    if (search) {
      employeeAnd.push({
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { employeeId: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { nicOrPassport: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    if (statusFilter === "pending") {
      employeeAnd.push({ isPassportHandOvered: false });
      employeeAnd.push({ NOT: hasRvDocs });
    } else if (statusFilter === "ready") {
      employeeAnd.push({ isPassportHandOvered: false });
      employeeAnd.push(hasRvDocs);
    } else if (statusFilter === "collected") {
      employeeAnd.push({ isPassportHandOvered: true });
    }

    const where: Prisma.HcuBatchItemWhereInput = {
      batchId,
      employeeId: { not: null },
      employee: { AND: employeeAnd, isDeleted: false },
    };

    const employeeSelect = {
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
      divisionCode: true,
      subdivisionCode: true,
      isHcuCleared: true,
      isPassportHandOvered: true,
      designation: { select: { title: true } },
      documents: {
        select: {
          documentType: true,
          isApproved: true,
          fileKey: true,
          visaImmigrationId: true,
          contractEndDate: true,
        },
      },
    };

    const [items, totalCount] = await Promise.all([
      prisma.hcuBatchItem.findMany({
        where,
        skip,
        take: limit,
        include: { employee: { select: employeeSelect } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.hcuBatchItem.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limit);
    return { items, totalCount, totalPages };
  }

  /** DEPENDANT batches: an employee's dependants are only surfaced for passport
   *  acknowledgement once every one of that employee's dependants is HCU cleared. */
  async getPassportAcknowledgementDependantsFiltered(
    batchId: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "ready" | "collected";
    } = {},
  ) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.max(1, Math.min(100, params.limit ?? 25));
    const search = params.search?.trim().toLowerCase();
    const statusFilter = params.statusFilter ?? "all";

    const items = await prisma.hcuBatchItem.findMany({
      where: { batchId, employeeId: { not: null }, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
            visaImmigration: {
              where: { relationWithCandidate: { not: "SELF" } },
              select: {
                id: true,
                passportFullName: true,
                passportNumber: true,
                passportNationality: true,
                relationWithCandidate: true,
                isHcuCleared: true,
                isPassportHandOvered: true,
                healthCheckResultStatus: true,
                documents: {
                  where: { documentType: DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT },
                  select: { fileKey: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // ponytail: group/filter/paginate in-memory — fine at HCU-batch scale (one division's
    // employees), revisit with a SQL-side aggregation if batches grow past a few hundred.
    let groups = items
      .map((item) => ({ emp: item.employee!, deps: item.employee!.visaImmigration }))
      .filter(({ deps }) => deps.length > 0 && deps.every((d) => d.isHcuCleared));

    if (search) {
      groups = groups.filter(
        ({ emp, deps }) =>
          emp.fullName?.toLowerCase().includes(search) ||
          emp.employeeId?.toLowerCase().includes(search) ||
          deps.some(
            (d) =>
              d.passportFullName?.toLowerCase().includes(search) ||
              d.passportNumber?.toLowerCase().includes(search),
          ),
      );
    }

    if (statusFilter === "collected") {
      groups = groups.filter(({ deps }) => deps.every((d) => d.isPassportHandOvered));
    } else if (statusFilter === "pending" || statusFilter === "ready") {
      groups = groups.filter(({ deps }) => deps.some((d) => !d.isPassportHandOvered));
    }

    const totalCount = groups.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const skip = (page - 1) * limit;
    const pagedGroups = groups.slice(skip, skip + limit);

    const dependants = pagedGroups.flatMap(({ emp, deps }) =>
      deps.map((d) => ({
        id: d.id,
        fullName: d.passportFullName,
        nicOrPassport: d.passportNumber,
        passportNationality: d.passportNationality,
        relationWithCandidate: d.relationWithCandidate,
        isPassportHandOvered: d.isPassportHandOvered ?? false,
        healthCheckResultStatus: d.healthCheckResultStatus,
        passportAcknowledgementFileKey: d.documents[0]?.fileKey ?? null,
        dependantEmployeeId: emp.id,
        dependantEmployeeLabel: `${emp.fullName}${emp.employeeId ? ` (${emp.employeeId})` : ""}`,
        divisionCode: emp.divisionCode,
        subdivisionCode: emp.subdivisionCode,
      })),
    );

    return { items: dependants, totalCount, totalPages };
  }

  async findBatchByCandidateId(candidateId: string) {
    const batchItem = await prisma.hcuBatchItem.findFirst({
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

  /** The latest HCU petty-cash status per candidate (own batches, not
   *  dependants'), for the given candidates — picked with a single
   *  DISTINCT ON query so Postgres does the "latest per candidate" work
   *  directly, with no intermediate row set materialized in Node. Used to
   *  batch-compute onboarding timeline stages for list-page stage filters. */
  async findLatestBatchItemsByCandidateIds(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.$queryRaw<
      Array<{ candidateId: string; pettyCashStatus: string | null; pettyCashIssuedAt: Date | null }>
    >(Prisma.sql`
      SELECT DISTINCT ON (hi."candidateId")
        hi."candidateId" AS "candidateId",
        pc."status" AS "pettyCashStatus",
        pc."issuedAt" AS "pettyCashIssuedAt"
      FROM "HcuBatchItem" hi
      JOIN "HcuBatch" hb ON hb."id" = hi."batchId"
      LEFT JOIN "PettyCash" pc ON pc."id" = hb."pettyCashId"
      WHERE hi."candidateId" IN (${Prisma.join(candidateIds)})
        AND hb."batchType" != 'DEPENDANT'
      ORDER BY hi."candidateId", hi."createdAt" DESC
    `);
  }

  async findBatchByEmployeeId(employeeId: string) {
    const batchItem = await prisma.hcuBatchItem.findFirst({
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

  async countBatchEmployeesWithReceiptSlip(batchId: string) {
    const [total, withReceipt] = await Promise.all([
      prisma.hcuBatchItem.count({
        where: { batchId, employeeId: { not: null }, employee: { isDeleted: false } },
      }),
      prisma.hcuBatchItem.count({
        where: {
          batchId,
          employee: {
            isDeleted: false,
            documents: {
              some: { documentType: "HCU-HC-RECEIPT" },
            },
          },
        },
      }),
    ]);
    return { total, withReceipt };
  }

  async countBatchCandidatesWithReceiptSlip(batchId: string) {
    const [total, withReceipt] = await Promise.all([
      prisma.hcuBatchItem.count({ where: { batchId, candidate: { isDeleted: false } } }),
      prisma.hcuBatchItem.count({
        where: {
          batchId,
          candidate: {
            documents: {
              some: { documentType: "HCU-HC-RECEIPT", visaImmigrationId: null },
            },
            isDeleted: false
          },
        },
      }),
    ]);
    return { total, withReceipt };
  }

  async getHcuBatchInfo() {
    const notYetBooked = { OR: [{ hcuAppointmentConfirm: false }, { hcuAppointmentConfirm: null }] };
    const hasArrivalDate = {
      OR: [
        { arrivalDateTime: { not: null } },
        { visaImmigration: { some: { arrivalDateToSriLanka: { not: null } } } },
      ],
    };
    const hasHealthCheck = { visaImmigration: { some: { healthCheckAppointment: { not: null } } } };

    const [total, open, closed, candidatesReady, employeesReady] = await Promise.all([
      prisma.hcuBatch.count(),
      prisma.hcuBatch.count({ where: { status: "OPEN" } }),
      prisma.hcuBatch.count({ where: { status: "CLOSED" } }),
      /** Candidates with arrival date + health check from Division ER, awaiting HCU booking upload */
      prisma.candidate.count({
        where: {
          isDeleted: false,
          isLeVisaIssued: true,
          ...notYetBooked,
          ...hasArrivalDate,
          ...hasHealthCheck,
        } as any,
      }),
      /** Employees with arrival date + health check from Division ER, awaiting HCU booking upload */
      prisma.employee.count({
        where: {
          isDeleted: false,
          isLeVisaIssued: true,
          ...notYetBooked,
          ...hasArrivalDate,
          ...hasHealthCheck,
        } as any,
      }),
    ]);

    const readyForBooking = candidatesReady + employeesReady;

    const passportPending = await this.getPassportAcknowledgementPendingCount();

    return { total, open, closed, readyForBooking, passportPending };
  }
  async getPassportAcknowledgementPendingCount() {
    const hasRvDocs = {
      AND: [
        { documents: { some: { documentType: DOCUMENT_TYPES.RV_STAMP } } },
        {
          documents: { some: { documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP } },
        },
      ],
    } as Prisma.CandidateWhereInput;

    return prisma.hcuBatchItem.count({
      where: {
        candidate: {
          isDeleted: false,
          isHcuCleared: true,
          isPassportHandOvered: false,
          NOT: hasRvDocs,
        },
      },
    });
  }
}
