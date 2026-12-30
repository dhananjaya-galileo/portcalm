import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { withAdvisoryLock } from "../../../utils/advisoryLock";
import { VisaPenaltyTypeValue } from "../utils/visaPenaltyRules";

export interface VisaPenaltyListFilters {
  search?: string;
  status?: "ACTIVE" | "CLEARED" | "WAIVED";
  penaltyType?: VisaPenaltyTypeValue;
  divisionCode?: string;
  subdivisionCode?: string;
  minAmount?: number;
  maxAmount?: number;
}

export class VisaPenaltyRepository {
  /**
   * Runs one person's penalty evaluation at a time. RV rows have a null
   * expiry, which the unique index doesn't cover, so two saves at once could
   * otherwise both create a row.
   */
  async withPersonLock<T>(visaImmigrationId: string, fn: () => Promise<T>): Promise<T> {
    return withAdvisoryLock(`visa-penalty:${visaImmigrationId}`, () => fn());
  }

  /** Visa immigration record with everything the penalty engine reads. */
  async findVisaImmigrationForPenalty(visaImmigrationId: string) {
    return prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
      select: {
        id: true,
        employeeId: true,
        relationWithCandidate: true,
        // Dependants' arrival is only saved here (Division ER booking details)
        arrivalDateTime: true,
        // An employee's booking details are saved on Employee
        employee: { select: { arrivalDateTime: true, isDeleted: true, activeCarder: true, employmentStatus: true } },
        passportDieSubmissionDate: true,
        residenceVisaApplicationType: true,
        residenceVisaExpiryDate: true,
        balancePeriodStatus: true,
        balancePeriodPassportSubmissionDate: true,
        balancePeriodDieSubmissionDate: true,
        // The RV being renewed is archived here when a renewal is submitted
        previousResidenceVisas: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { expiryDate: true, createdAt: true },
        },
      },
    });
  }

  /** Purpose (ONBOARDING/RENEWAL) of the employee's latest RV batch of this type. */
  async findLatestRvBatchPurpose(employeeId: string, batchType: "EMPLOYEE" | "DEPENDANT") {
    const item = await prisma.rvBatchItem.findFirst({
      where: { employeeId, batch: { batchType } },
      orderBy: { createdAt: "desc" },
      select: { batch: { select: { purpose: true } } },
    });
    return item?.batch.purpose ?? null;
  }

  /**
   * When the Visa Team first received the passport: the earliest passport
   * acknowledgement uploaded since `since` (the start of the RV cycle).
   * Earliest, because regenerating the acknowledgement uploads a new PDF.
   * The employee's own acknowledgement is stored without a visaImmigrationId;
   * a dependant's is stored with theirs.
   */
  async findFirstPassportAcknowledgementDate(
    employeeId: string,
    visaImmigrationId: string | null,
    since: Date | null,
  ) {
    const doc = await prisma.employeeDocument.findFirst({
      where: {
        employeeId,
        visaImmigrationId,
        documentType: DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
        ...(since && { uploadedAt: { gte: since } }),
      },
      orderBy: { uploadedAt: "asc" },
      select: { uploadedAt: true },
    });
    return doc?.uploadedAt ?? null;
  }

  /**
   * The penalty for this visa cycle. A person has a single RV (first issuance)
   * penalty, so RV ignores the expiry date — it moves if the arrival date is
   * corrected. Each renewal / balance period is its own cycle, keyed by the
   * expiring RV's date.
   */
  async findPenaltyForCycle(
    visaImmigrationId: string,
    penaltyType: VisaPenaltyTypeValue,
    visaExpiryDate: Date,
  ) {
    return prisma.visaPenalty.findFirst({
      where: {
        visaImmigrationId,
        penaltyType,
        ...(penaltyType !== "RV" && { visaExpiryDate }),
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createPenalty(data: Prisma.VisaPenaltyUncheckedCreateInput) {
    return prisma.visaPenalty.create({ data });
  }

  async updatePenalty(id: string, data: Prisma.VisaPenaltyUncheckedUpdateInput) {
    return prisma.visaPenalty.update({ where: { id }, data });
  }

  async deletePenalty(id: string) {
    return prisma.visaPenalty.delete({ where: { id } });
  }

  /**
   * Whether this person is in an RV request batch (the DIE request for their
   * RV has been raised). Employees are in EMPLOYEE batches; a dependant is
   * covered by their employee's item in a DEPENDANT batch.
   */
  async isInRvRequestBatch(employeeId: string, isSelf: boolean) {
    const count = await prisma.rvRequestItem.count({
      where: {
        employeeId,
        rvBatchItem: { batch: { batchType: isSelf ? "EMPLOYEE" : "DEPENDANT" } },
      },
    });
    return count > 0;
  }

  /** Saves the DIE date only if none is saved yet. False if one already was. */
  async setDieSubmissionDateIfEmpty(visaImmigrationId: string, passportDieSubmissionDate: Date) {
    const { count } = await prisma.employeeVisaImmigration.updateMany({
      where: { id: visaImmigrationId, passportDieSubmissionDate: null },
      data: { passportDieSubmissionDate },
    });
    return count > 0;
  }

  /** Saves the balance-period DIE date only if none is saved yet. False if one already was. */
  async setBalancePeriodDieSubmissionDateIfEmpty(visaImmigrationId: string, balancePeriodDieSubmissionDate: Date) {
    const { count } = await prisma.employeeVisaImmigration.updateMany({
      where: { id: visaImmigrationId, balancePeriodDieSubmissionDate: null },
      data: { balancePeriodDieSubmissionDate },
    });
    return count > 0;
  }

  async findPenaltyDetails(id: string) {
    return prisma.visaPenalty.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeNo: true,
            email: true,
            contactNumber: true,
            nationality: true,
            divisionCode: true,
            subdivisionCode: true,
            commencementDate: true,
            contractEndDate: true,
            designation: { select: { title: true } },
          },
        },
        visaImmigration: {
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            passportNumber: true,
            passportNationality: true,
            passportDateExpiry: true,
            residenceVisaNumber: true,
            residenceVisaIssuedDate: true,
            residenceVisaExpiryDate: true,
            // RVs archived at each renewal, to find the ones this penalty's cycle used
            previousResidenceVisas: {
              orderBy: { createdAt: "asc" },
              select: {
                visaNumber: true,
                issuedDate: true,
                expiryDate: true,
                createdAt: true,
                // Set when a 6-month RV was balance-stamped
                documents: {
                  where: { documentType: DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP },
                  select: { id: true },
                  take: 1,
                },
              },
            },
          },
        },
        waivedByUser: { select: { name: true } },
      },
    });
  }

  /** The RV request batch this person's RV went through most recently, up to `before`. */
  async findLatestRvRequestForPerson(employeeId: string, isSelf: boolean, before: Date) {
    return prisma.rvRequestItem.findFirst({
      where: {
        employeeId,
        rvBatchItem: { batch: { batchType: isSelf ? "EMPLOYEE" : "DEPENDANT" } },
        createdAt: { lte: before },
      },
      orderBy: { createdAt: "desc" },
      select: {
        rvRequestBatch: { select: { requestNo: true } },
        rvBatchItem: {
          select: { batch: { select: { batchNo: true, batchType: true, purpose: true } } },
        },
      },
    });
  }

  async findPenaltyById(id: string) {
    return prisma.visaPenalty.findUnique({ where: { id } });
  }

  /** Filters shared by the list and the per-holder tab counts. */
  private buildListWhere(params: VisaPenaltyListFilters): Prisma.VisaPenaltyWhereInput {
    const { search, status, penaltyType, divisionCode, subdivisionCode, minAmount, maxAmount } = params;
    const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });

    // Cleared = CHARGED: set by the billing run, or by hand when adding / editing a penalty
    const statusWhere: Prisma.VisaPenaltyWhereInput =
      status === "ACTIVE"
        ? { status: "ACTIVE", isBilled: false }
        : status === "CLEARED"
          ? { status: "CHARGED" }
          : status === "WAIVED"
            ? { status: "WAIVED" }
            : {};

    return {
      ...statusWhere,
      ...(penaltyType && { penaltyType }),
      ...((minAmount !== undefined || maxAmount !== undefined) && {
        penaltyAmount: {
          ...(minAmount !== undefined && { gte: minAmount }),
          ...(maxAmount !== undefined && { lte: maxAmount }),
        },
      }),
      ...((divisionCode || subdivisionCode) && {
        employee: {
          ...(divisionCode && { divisionCode }),
          ...(subdivisionCode && { subdivisionCode }),
        },
      }),
      ...(search && {
        OR: [
          { employee: { fullName: contains(search) } },
          { employee: { employeeNo: contains(search) } },
          { employee: { nicOrPassport: contains(search) } },
          { employee: { email: contains(search) } },
          { visaImmigration: { passportFullName: contains(search) } },
          { visaImmigration: { passportNumber: contains(search) } },
        ],
      }),
    };
  }

  /** The engine treats anything other than SELF as a dependant, null included. */
  private holderWhere(holder: "EMPLOYEE" | "DEPENDANT"): Prisma.VisaPenaltyWhereInput {
    return holder === "EMPLOYEE"
      ? { visaImmigration: { relationWithCandidate: "SELF" } }
      : {
          visaImmigration: {
            OR: [{ relationWithCandidate: { not: "SELF" } }, { relationWithCandidate: null }],
          },
        };
  }

  async findPenaltiesPaginated(params: VisaPenaltyListFilters & {
    page: number;
    limit: number;
    holder?: "EMPLOYEE" | "DEPENDANT";
  }) {
    const { page, limit, holder } = params;

    // Tab counts use every filter except the tab (holder) itself
    const base = this.buildListWhere(params);
    const where: Prisma.VisaPenaltyWhereInput = holder
      ? { AND: [base, this.holderWhere(holder)] }
      : base;

    const [items, totalCount, allCount, employeeCount] = await Promise.all([
      prisma.visaPenalty.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeNo: true,
              divisionCode: true,
              subdivisionCode: true,
            },
          },
          visaImmigration: {
            select: {
              id: true,
              passportFullName: true,
              passportNumber: true,
              relationWithCandidate: true,
            },
          },
          waivedByUser: { select: { name: true } },
        },
      }),
      prisma.visaPenalty.count({ where }),
      prisma.visaPenalty.count({ where: base }),
      prisma.visaPenalty.count({ where: { AND: [base, this.holderWhere("EMPLOYEE")] } }),
    ]);

    return {
      items,
      totalCount,
      holderCounts: { all: allCount, employee: employeeCount, dependant: allCount - employeeCount },
    };
  }

  /** Employees and their visa holders matching a name, EPF, NIC/passport no. or email. */
  async searchPeopleForPenalty(search: string, take = 15) {
    const contains = { contains: search, mode: "insensitive" as const };
    return prisma.employee.findMany({
      where: {
        isDeleted: false,
        visaImmigration: { some: {} },
        OR: [
          { fullName: contains },
          { employeeNo: contains },
          { nicOrPassport: contains },
          { email: contains },
          { visaImmigration: { some: { passportFullName: contains } } },
          { visaImmigration: { some: { passportNumber: contains } } },
        ],
      },
      orderBy: { fullName: "asc" },
      take,
      select: {
        id: true,
        fullName: true,
        employeeNo: true,
        isDeleted: true,
        activeCarder: true,
        employmentStatus: true,
        divisionCode: true,
        subdivisionCode: true,
        arrivalDateTime: true,
        visaImmigration: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            arrivalDateTime: true,
            passportDieSubmissionDate: true,
            residenceVisaApplicationType: true,
            residenceVisaExpiryDate: true,
            balancePeriodStatus: true,
            balancePeriodDieSubmissionDate: true,
            previousResidenceVisas: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { expiryDate: true },
            },
          },
        },
      },
    });
  }

  /** The employee's own visa immigration record (relation SELF). */
  async findSelfVisaImmigrationId(employeeId: string) {
    const vi = await prisma.employeeVisaImmigration.findFirst({
      where: { employeeId, relationWithCandidate: "SELF" },
      select: { id: true },
    });
    return vi?.id ?? null;
  }

  /** The person's most recent RV/RRV penalty, or balance period penalty, if any. */
  async findLatestPenaltyForPerson(visaImmigrationId: string, balancePeriod = false) {
    return prisma.visaPenalty.findFirst({
      where: {
        visaImmigrationId,
        penaltyType: balancePeriod ? "BALANCE_PERIOD" : { not: "BALANCE_PERIOD" },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, penaltyType: true, penaltyAmount: true, status: true },
    });
  }

  /**
   * Billing run: charges every ACTIVE, unbilled penalty of these visa holders.
   * WAIVED and already CHARGED penalties are left as they are.
   */
  async chargeActivePenaltiesForVisas(visaImmigrationIds: string[], billedAt: Date) {
    if (visaImmigrationIds.length === 0) return 0;
    const { count } = await prisma.visaPenalty.updateMany({
      where: { visaImmigrationId: { in: visaImmigrationIds }, status: "ACTIVE", isBilled: false },
      data: { status: "CHARGED", isBilled: true, billedAt },
    });
    return count;
  }

  /**
   * Billing run: balance period penalties that belong to this period. The billed date
   * decides when it is set; an unbilled penalty falls back to its created date.
   * `to` is exclusive. WAIVED penalties are left out.
   */
  async findBalancePeriodPenaltiesForPeriod(from: Date, to: Date) {
    return prisma.visaPenalty.findMany({
      where: {
        penaltyType: "BALANCE_PERIOD",
        status: { in: ["ACTIVE", "CHARGED"] },
        OR: [
          { billedAt: { gte: from, lt: to } },
          { billedAt: null, createdAt: { gte: from, lt: to } },
        ],
      },
      select: { id: true, visaImmigrationId: true, status: true },
    });
  }

  /** Billing run: charges these ACTIVE, unbilled penalties with the given billed date. */
  async chargePenaltiesByIds(ids: string[], billedAt: Date) {
    if (ids.length === 0) return 0;
    const { count } = await prisma.visaPenalty.updateMany({
      where: { id: { in: ids }, status: "ACTIVE", isBilled: false },
      data: { status: "CHARGED", isBilled: true, billedAt },
    });
    return count;
  }

  /** Billing report: penalties of these visa holders charged between the two dates. */
  async findChargedPenaltiesForVisas(visaImmigrationIds: string[], billedFrom: Date, billedTo: Date) {
    if (visaImmigrationIds.length === 0) return [];
    return prisma.visaPenalty.findMany({
      where: {
        visaImmigrationId: { in: visaImmigrationIds },
        status: "CHARGED",
        isBilled: true,
        billedAt: { gte: billedFrom, lte: billedTo },
      },
      select: { visaImmigrationId: true, penaltyType: true, penaltyAmount: true, billedAt: true },
    });
  }

  /** Divisions / subdivisions of employees that have at least one penalty. */
  async findPenaltyOrgUnits() {
    return prisma.employee.findMany({
      where: { visaPenalties: { some: {} } },
      select: { divisionCode: true, subdivisionCode: true },
      distinct: ["divisionCode", "subdivisionCode"],
    });
  }
}
