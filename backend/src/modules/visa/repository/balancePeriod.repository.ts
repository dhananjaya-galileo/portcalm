import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { BALANCE_PERIOD_EXCLUDED_EMPLOYMENT_STATUSES } from "../utils/balancePeriod";

export interface BalancePeriodListFilters {
  search?: string;
  divisionCode?: string;
  subdivisionCode?: string;
}

export type BalancePeriodView = "UPCOMING" | "ALL" | "STAMPED";

const BALANCE_PERIOD_DOCUMENT_TYPES = [
  DOCUMENT_TYPES.BALANCE_PERIOD_PASSPORT_ACK,
  DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP,
];

/** Employee who hasn't left. */
const activeEmployeeWhere: Prisma.EmployeeWhereInput = {
  isDeleted: false,
  activeCarder: true,
  employmentStatus: { notIn: [...BALANCE_PERIOD_EXCLUDED_EMPLOYMENT_STATUSES] },
};

export class BalancePeriodRepository {
  /**
   * Balance period of an employee who hasn't left, once their RV is issued:
   * before that nothing can be done for them on the page. ALL is every pending
   * one; UPCOMING narrows it to RVs expiring by `upcomingUntil` (overdue ones
   * included) whose passport hasn't gone to DIE yet; STAMPED is the ones
   * already stamped.
   */
  private listWhere(
    params: BalancePeriodListFilters & { view: BalancePeriodView; upcomingUntil: Date },
  ): Prisma.EmployeeVisaImmigrationWhereInput {
    const { search, divisionCode, subdivisionCode, view, upcomingUntil } = params;
    const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });
    return {
      balancePeriodStatus: view === "STAMPED" ? "STAMPED" : "REQUIRED",
      residenceVisaExpiryDate:
        view === "UPCOMING" ? { not: null, lt: upcomingUntil } : { not: null },
      ...(view === "UPCOMING" && { balancePeriodDieSubmissionDate: null }),
      employee: {
        ...activeEmployeeWhere,
        ...(divisionCode && { divisionCode }),
        ...(subdivisionCode && { subdivisionCode }),
      },
      ...(search && {
        OR: [
          { employee: { fullName: contains(search) } },
          { employee: { employeeNo: contains(search) } },
          { employee: { nicOrPassport: contains(search) } },
          { employee: { email: contains(search) } },
          { passportFullName: contains(search) },
          { passportNumber: contains(search) },
        ],
      }),
    };
  }

  /** The engine treats anything other than SELF as a dependant, null included. */
  private holderWhere(holder: "EMPLOYEE" | "DEPENDANT"): Prisma.EmployeeVisaImmigrationWhereInput {
    return holder === "EMPLOYEE"
      ? { relationWithCandidate: "SELF" }
      : { OR: [{ relationWithCandidate: { not: "SELF" } }, { relationWithCandidate: null }] };
  }

  async findPendingPaginated(
    params: BalancePeriodListFilters & {
      page: number;
      limit: number;
      holder: "EMPLOYEE" | "DEPENDANT";
      view: BalancePeriodView;
      upcomingUntil: Date;
    },
  ) {
    const { page, limit, holder, view } = params;
    // Tab counts use every filter except the tab itself
    const base = this.listWhere(params);
    const where: Prisma.EmployeeVisaImmigrationWhereInput = { AND: [base, this.holderWhere(holder)] };
    const viewCount = (v: BalancePeriodView) =>
      prisma.employeeVisaImmigration.count({ where: this.listWhere({ ...params, view: v }) });

    const [items, totalCount, employeeCount, dependantCount, upcoming, all, stamped] = await Promise.all([
      prisma.employeeVisaImmigration.findMany({
        where,
        orderBy:
          view === "STAMPED"
            ? // Latest balance stamp first
            [{ residenceVisaIssuedDate: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }]
            : // Soonest-expiring 6-month RV first
            [{ residenceVisaExpiryDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          employeeId: true,
          relationWithCandidate: true,
          passportFullName: true,
          passportNumber: true,
          passportNationality: true,
          residenceVisaNumber: true,
          residenceVisaIssuedDate: true,
          residenceVisaExpiryDate: true,
          balancePeriodStatus: true,
          balancePeriodPassportSubmissionDate: true,
          balancePeriodDieSubmissionDate: true,
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeNo: true,
              divisionCode: true,
              subdivisionCode: true,
            },
          },
          // STAMPED: the 6-month RV, archived with the balance stamp linked to it
          previousResidenceVisas: {
            where: { documents: { some: { documentType: DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP } } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              visaNumber: true,
              issuedDate: true,
              expiryDate: true,
              documents: {
                where: { documentType: DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP },
                orderBy: { uploadedAt: "desc" },
                take: 1,
                select: { fileKey: true },
              },
            },
          },
          // The service keeps it only if it is for the current 6-month RV
          visaPenalties: {
            where: { penaltyType: "BALANCE_PERIOD" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              id: true,
              visaExpiryDate: true,
              overdueDays: true,
              penaltyAmount: true,
              status: true,
              isBilled: true,
            },
          },
        },
      }),
      prisma.employeeVisaImmigration.count({ where }),
      prisma.employeeVisaImmigration.count({ where: { AND: [base, this.holderWhere("EMPLOYEE")] } }),
      prisma.employeeVisaImmigration.count({ where: { AND: [base, this.holderWhere("DEPENDANT")] } }),
      viewCount("UPCOMING"),
      viewCount("ALL"),
      viewCount("STAMPED"),
    ]);

    return {
      items,
      totalCount,
      holderCounts: { employee: employeeCount, dependant: dependantCount },
      viewCounts: { upcoming, all, stamped },
    };
  }

  /** Divisions / subdivisions of employees listed on the page (pending or stamped). */
  async findPendingOrgUnits() {
    return prisma.employee.findMany({
      where: {
        ...activeEmployeeWhere,
        visaImmigration: {
          some: { balancePeriodStatus: { in: ["REQUIRED", "STAMPED"] }, residenceVisaExpiryDate: { not: null } },
        },
      },
      select: { divisionCode: true, subdivisionCode: true },
      distinct: ["divisionCode", "subdivisionCode"],
    });
  }

  /**
   * Latest balance period passport acknowledgement / stamp of these people.
   * An employee's own documents are stored without a visaImmigrationId, a
   * dependant's with theirs (same as the RV documents).
   */
  async findLatestDocuments(people: { visaImmigrationId: string; employeeId: string; isSelf: boolean }[]) {
    if (people.length === 0) return [];
    const selfEmployeeIds = people.filter((p) => p.isSelf).map((p) => p.employeeId);
    const dependantIds = people.filter((p) => !p.isSelf).map((p) => p.visaImmigrationId);
    return prisma.employeeDocument.findMany({
      where: {
        documentType: { in: BALANCE_PERIOD_DOCUMENT_TYPES },
        OR: [
          ...(selfEmployeeIds.length ? [{ employeeId: { in: selfEmployeeIds }, visaImmigrationId: null }] : []),
          ...(dependantIds.length ? [{ visaImmigrationId: { in: dependantIds } }] : []),
        ],
      },
      orderBy: { uploadedAt: "desc" },
      select: { employeeId: true, visaImmigrationId: true, documentType: true, fileKey: true, uploadedAt: true },
    });
  }

  async findForBalancePeriod(visaImmigrationId: string) {
    return prisma.employeeVisaImmigration.findUnique({
      where: { id: visaImmigrationId },
      select: {
        id: true,
        employeeId: true,
        relationWithCandidate: true,
        passportFullName: true,
        passportNumber: true,
        passportNationality: true,
        passportDateIssued: true,
        passportDateExpiry: true,
        passportPlaceIssued: true,
        residenceVisaNumber: true,
        residenceVisaIssuedDate: true,
        residenceVisaExpiryDate: true,
        residenceVisaPaymentDate: true,
        residenceVisaApplicationType: true,
        residenceVisaValidityPeriod: true,
        balancePeriodStatus: true,
        balancePeriodPassportSubmissionDate: true,
        balancePeriodDieSubmissionDate: true,
        employee: {
          select: {
            isDeleted: true,
            activeCarder: true,
            employmentStatus: true,
            fullName: true,
            nicOrPassport: true,
            nationality: true,
            contractEndDate: true,
          },
        },
      },
    });
  }

  /**
   * Saves the passport submission date while the balance period is pending
   * and its DIE date isn't saved yet. False otherwise.
   */
  async setPassportSubmissionDate(visaImmigrationId: string, balancePeriodPassportSubmissionDate: Date) {
    const { count } = await prisma.employeeVisaImmigration.updateMany({
      where: { id: visaImmigrationId, balancePeriodStatus: "REQUIRED", balancePeriodDieSubmissionDate: null },
      data: { balancePeriodPassportSubmissionDate },
    });
    return count > 0;
  }

  /**
   * Balance period stamped: the 6-month RV goes to the RV history and the
   * stamp becomes the current RV. Only if the row is still pending with the
   * same RV (so two uploads can't both archive it). False otherwise.
   * The payment date isn't carried over: no new RV payment is made for the
   * balance period, so the stamp doesn't count as a new RV for billing.
   * The stamp document is linked to the archived 6-month RV: that link is how
   * a 6-month RV is known to have been balance-stamped (penalty details).
   */
  async stampBalancePeriod(
    current: {
      id: string;
      employeeId: string;
      isSelf: boolean;
      residenceVisaNumber: string;
      residenceVisaIssuedDate: Date;
      residenceVisaExpiryDate: Date;
      residenceVisaPaymentDate: Date | null;
      residenceVisaApplicationType: "FIRST_ISSUANCE" | "EXTENSION" | null;
      residenceVisaValidityPeriod: string | null;
      passportNumber: string;
      passportDateIssued: Date;
      passportDateExpiry: Date;
      passportPlaceIssued: string;
    },
    stamp: { residenceVisaNumber: string; residenceVisaIssuedDate: Date; residenceVisaExpiryDate: Date; validityPeriod: string },
    document: { fileName: string; fileKey: string; fileSize: number; mimeType: string; contractEndDate: Date | null },
  ) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.employeeVisaImmigration.updateMany({
        where: {
          id: current.id,
          balancePeriodStatus: "REQUIRED",
          residenceVisaExpiryDate: current.residenceVisaExpiryDate,
        },
        data: {
          balancePeriodStatus: "STAMPED",
          residenceVisaNumber: stamp.residenceVisaNumber,
          residenceVisaIssuedDate: stamp.residenceVisaIssuedDate,
          residenceVisaExpiryDate: stamp.residenceVisaExpiryDate,
          residenceVisaValidityPeriod: stamp.validityPeriod,
          residenceVisaPaymentDate: null,
        },
      });
      if (count === 0) return false;
      const archived = await tx.employeePreviousResidenceVisa.create({
        data: {
          visaImmigrationId: current.id,
          visaNumber: current.residenceVisaNumber,
          issuedDate: current.residenceVisaIssuedDate,
          expiryDate: current.residenceVisaExpiryDate,
          visaPaymentDate: current.residenceVisaPaymentDate,
          residenceVisaApplicationType: current.residenceVisaApplicationType,
          residenceVisaValidityPeriod: current.residenceVisaValidityPeriod,
          passportNumber: current.passportNumber,
          passportDateIssued: current.passportDateIssued,
          passportDateExpiry: current.passportDateExpiry,
          passportPlaceIssued: current.passportPlaceIssued,
        },
      });
      // An employee's own documents carry no visaImmigrationId, a dependant's do
      await tx.employeeDocument.create({
        data: {
          employeeId: current.employeeId,
          visaImmigrationId: current.isSelf ? null : current.id,
          previousResidenceVisaId: archived.id,
          documentType: DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP,
          ...document,
        },
      });
      return true;
    });
  }

  /** Whether another person already holds this RV number. */
  async isResidenceVisaNumberTaken(residenceVisaNumber: string, exceptVisaImmigrationId: string) {
    const count = await prisma.employeeVisaImmigration.count({
      where: { residenceVisaNumber, id: { not: exceptVisaImmigrationId } },
    });
    return count > 0;
  }

  /**
   * People still waiting for the balance period whose 6-month RV expires
   * between the two dates and whose passport hasn't gone to DIE yet.
   */
  async findReminderCandidates(from: Date, to: Date) {
    return prisma.employeeVisaImmigration.findMany({
      where: {
        balancePeriodStatus: "REQUIRED",
        balancePeriodDieSubmissionDate: null,
        residenceVisaExpiryDate: { gte: from, lt: to },
        employee: activeEmployeeWhere,
      },
      select: {
        id: true,
        relationWithCandidate: true,
        passportFullName: true,
        residenceVisaExpiryDate: true,
        employee: { select: { id: true, fullName: true, email: true, subdivisionCode: true } },
      },
    });
  }
}
