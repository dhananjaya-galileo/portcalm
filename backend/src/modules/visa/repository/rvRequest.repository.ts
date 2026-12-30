import { prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import type { Prisma } from "../../../../prisma/generated/prisma/client";

export class RvRequestRepository {
  async createRvRequestBatch(data: { rvBatchId: string; requestNo: string }) {
    return prisma.rvRequestBatch.create({
      data,
    });
  }

  async addItemsToRvRequestBatch(items: any[]) {
    return prisma.rvRequestItem.createMany({
      data: items,
    });
  }

  async getLastBatch() {
    return prisma.rvRequestBatch.findFirst({
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async getRvRequestBatchById(id: string) {
    return prisma.rvRequestBatch.findUnique({
      where: { id },
      include: {
        rvBatch: true,
        items: {
          include: {
            candidate: {
              include: {
                designation: true,
                visaImmigration: true,
              },
            },
            rvBatchItem: true,
          },
        },
      },
    });
  }

  async getAllRvRequestBatches() {
    return prisma.rvRequestBatch.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        _count: {
          select: {
            items: {
              where: { employee: { isDeleted: false } }
            }
          },
        },
        rvBatch: {
          select: {
            batchType: true,
            purpose: true,
            division: {
              select: { id: true, companyName: true, productCode: true },
            },
            subdivision: {
              select: { id: true, lobName: true, lobCode: true },
            },
          },
        },
      },
    });
  }

  async getAllRvRequestBatchesPaginated(
    page: number,
    limit: number,
    search?: string,
    status?: "all" | "OPEN" | "CLOSED",
    batchType?: "EMPLOYEE" | "DEPENDANT",
  ) {
    const skip = (page - 1) * limit;
    const searchTrim = search?.trim();

    const where: Prisma.RvRequestBatchWhereInput = {};
    if (searchTrim) {
      where.requestNo = { contains: searchTrim, mode: "insensitive" };
    }
    if (status === "OPEN" || status === "CLOSED") {
      where.status = status;
    }
    if (batchType) {
      where.rvBatch = { batchType };
    }

    const [batches, totalCount] = await Promise.all([
      prisma.rvRequestBatch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              items: {
                where: { employee: { isDeleted: false } },
              },
            },
          },
          rvBatch: {
            select: {
              batchType: true,
              purpose: true,
              division: {
                select: { id: true, companyName: true, productCode: true },
              },
              subdivision: {
                select: { id: true, lobName: true, lobCode: true },
              },
            },
          },
        },
      }),
      prisma.rvRequestBatch.count({ where }),
    ]);

    return {
      batches,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getRvRequestBatchEmployees(
    rvRequestBatchId: string,
    page: number,
    limit: number,
    batchType?: string,
  ) {
    const skip = (page - 1) * limit;
    const includeDependants = batchType !== "EMPLOYEE";

    const [items, totalCount] = await Promise.all([
      prisma.rvRequestItem.findMany({
        where: { rvRequestBatchId, employee: { isDeleted: false } },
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
              commencementDate: true,
              contractEndDate: true,
              previousContractEndDate: true,
              isRvIssued: true,
              isPassportHandOvered: true,
              isPassportCollected: true,
              designation: {
                select: { title: true },
              },
              // EMPLOYEE batches only need the employee's own record (for the
              // DIE submission date); DEPENDANT batches need everyone.
              visaImmigration: {
                ...(!includeDependants && { where: { relationWithCandidate: "SELF" } }),
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  isPassportCollected: true,
                  isPassportHandOvered: true,
                  residenceVisaExpiryDate: true,
                  residenceVisaNumber: true,
                  passportDieSubmissionDate: true,
                  documents: {
                    where: {
                      documentType: {
                        in: [DOCUMENT_TYPES.RV_STAMP, DOCUMENT_TYPES.RV_PAYMENT_SLIP],
                      },
                    },
                    select: { documentType: true },
                  },
                },
              },
              documents: true,
            },
          },
          rvBatchItem: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.rvRequestItem.count({ where: { rvRequestBatchId } }),
    ]);

    return { items, totalCount };
  }

  async getRvRequestBatchStatus(id: string) {
    return prisma.rvRequestBatch.findUnique({
      where: { id },
      select: { status: true, rvBatch: { select: { batchType: true } } },
    });
  }

  /**
   * Latest RV extension submission per employee. Submitting an extension
   * starts a new RV cycle, so RV request items created before it belong to a
   * finished cycle.
   */
  async findLatestRenewalSubmittedAt(employeeIds: string[]) {
    const rows = await prisma.employeeEvent.groupBy({
      by: ["employeeId"],
      where: { employeeId: { in: employeeIds }, eventType: "RENEWAL" },
      _max: { createdAt: true },
    });
    const map = new Map<string, Date>();
    rows.forEach((r) => {
      if (r._max.createdAt) map.set(r.employeeId, r._max.createdAt);
    });
    return map;
  }

  /**
   * True when the employee's RV was extended and the renewal hasn't reached
   * an EMPLOYEE RV request batch yet — RV uploads, handover and the DIE date
   * would otherwise land on the previous cycle's request.
   */
  async isRenewalAwaitingRvRequest(employeeId: string) {
    const renewalAt = (await this.findLatestRenewalSubmittedAt([employeeId])).get(employeeId);
    if (!renewalAt) return false;
    const count = await prisma.rvRequestItem.count({
      where: {
        employeeId,
        createdAt: { gt: renewalAt },
        rvBatchItem: { batch: { batchType: "EMPLOYEE" } },
      },
    });
    return count === 0;
  }

  async closeRvRequestBatch(id: string) {
    return prisma.rvRequestBatch.update({
      where: { id },
      data: { status: "CLOSED" },
    });
  }

  async getRvRequestBatchInfo() {
    const [total, open, approved, pendingHandover] = await Promise.all([
      prisma.rvRequestBatch.count(),
      prisma.rvRequestBatch.count({ where: { status: "OPEN" } }),
      prisma.rvRequestBatch.count({ where: { status: "APPROVED" } }),
      prisma.rvRequestItem.count({
        where: {
          candidate: {
            isPassportCollected: {
              not: true,
            },
            isDeleted: false,
          },
        },
      }),
    ]);

    return { total, open, approved, pendingHandover };
  }

  // RV request items are keyed by employeeId, and an employee's id is the
  // same as the candidate id they onboarded from.
  async findBatchByCandidateId(candidateId: string) {
    const item = await prisma.rvRequestItem.findFirst({
      where: {
        employeeId: candidateId,
        rvRequestBatch: { batchType: { not: "DEPENDANT" } },
      },
      include: { rvRequestBatch: true },
      orderBy: { createdAt: "desc" },
    });
    return item?.rvRequestBatch ?? null;
  }
}
