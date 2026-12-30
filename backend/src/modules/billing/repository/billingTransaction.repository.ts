import {
  Prisma,
  BillingTransaction,
  BillingCategory,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { BaseRepository } from "../../../core/BaseRepository";

export class BillingTransactionRepository extends BaseRepository<BillingTransaction> {
  private defaultIncludes() {
    const visaSelect = {
      select: {
        id: true,
        relationWithCandidate: true,
        passportNumber: true,
        passportFullName: true,
        landingEndorsementIssuedDate: true,
        landingEndorsementReissuedDate: true,
        healthCheckAppointment: true,
        healthCheckPassedDate: true,
        residenceVisaApplicationType: true,
        residenceVisaIssuedDate: true,
        residenceVisaValidityPeriod: true,
        // Re-endorsement history — the LEP report resolves which LE date was billed
        // (utils/leBilledDate.util.ts), since the current date is overwritten on re-endorsement.
        leHistories: { select: { leIssueDate: true } },
      },
    };
    // Employee visas also carry health-check history — the ONB expat report shows the
    // oldest passed date, mirroring the ONB billing rule (rules/onboarding.service.ts).
    const employeeVisaSelect = {
      select: {
        ...visaSelect.select,
        residenceVisaPaymentDate: true,
        healthCheckHistories: {
          where: { healthCheckPassedDate: { not: null } },
          select: { healthCheckPassedDate: true },
          orderBy: { healthCheckPassedDate: "asc" as const },
          take: 1,
        },
        // Archived RVs (moved here on RV extension) — the RVP report resolves which record was
        // billed (utils/rvBilledRecord.util.ts) and shows its validity period / remark.
        previousResidenceVisas: {
          select: {
            issuedDate: true,
            visaPaymentDate: true,
            residenceVisaApplicationType: true,
            residenceVisaValidityPeriod: true,
          },
        },
      },
    };
    return {
      candidate: { include: { visaImmigration: visaSelect } },
      employee: {
        include: {
          visaImmigration: employeeVisaSelect,
          // Any row = internal transfer; the oldest holds the original groupDateOfJoin
          // (same source the ONB/HRM billing rules use via billingEngine.service.ts).
          internalTransfers: {
            select: { groupDateOfJoin: true },
            orderBy: { createdAt: "asc" as const },
            take: 1,
          },
        },
      },
      billingPeriod: true,
    };
  }

  async findById(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingTransaction | null> {
    const client = getPrismaClient(tx);
    return client.billingTransaction.findUnique({
      where: { id, employee: { isDeleted: false } },
      include: this.defaultIncludes(),
    });
  }

  async findAll(
    filters: {
      candidateId?: string;
      billingPeriodId?: string;
      billingCategory?: BillingCategory | BillingCategory[];
      divisionCode?: string;
      subdivisionCode?: string;
      isExpat?: boolean;
      // undefined = all rows; false = entity's own (SELF) rows only; true = dependent rows only.
      // Employees and their dependents are now separate BillingTransaction rows, each with
      // their own eligibility per period, so callers paginate the two lists independently.
      isDependent?: boolean;
    } = {},
    pagination?: { skip: number; limit: number },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const where: Prisma.BillingTransactionWhereInput = {};

    if (filters.candidateId) {
      where.candidateId = filters.candidateId;
    }

    if (filters.billingPeriodId) {
      where.billingPeriodId = filters.billingPeriodId;
    }

    if (Array.isArray(filters.billingCategory)) {
      where.billingCategory = { in: filters.billingCategory };
    } else if (filters.billingCategory) {
      where.billingCategory = filters.billingCategory;
    }

    if (filters.divisionCode) {
      where.divisionCode = filters.divisionCode;
    }

    if (filters.isDependent !== undefined) {
      where.dependentVisaImmigrationId = filters.isDependent ? { not: "" } : "";
    }

    const andConditions: Prisma.BillingTransactionWhereInput[] = [];

    if (filters.subdivisionCode) {
      // A non-null snapshot is authoritative (e.g. HRM internal-transfer attribution) —
      // only fall back to the entity's live subdivisionCode when the snapshot is null.
      andConditions.push({
        OR: [
          { subdivisionCode: filters.subdivisionCode },
          {
            subdivisionCode: null,
            OR: [
              { candidate: { subdivisionCode: filters.subdivisionCode } },
              { employee: { subdivisionCode: filters.subdivisionCode } },
            ],
          },
        ]
      });
    }

    if (filters.isExpat !== undefined) {
      andConditions.push({
        OR: [
          { candidate: { isExpat: filters.isExpat } },
          { employee: { isExpat: filters.isExpat } },
        ]
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const notDeletedWhere: Prisma.BillingTransactionWhereInput = {
      ...where,
      OR: [
        { candidate: { isDeleted: false } },
        { employee: { isDeleted: false } },
      ],
    };

    const [data, total] = await Promise.all([
      client.billingTransaction.findMany({
        where: notDeletedWhere,
        include: this.defaultIncludes(),
        orderBy: [
          // { employee: { commencementDate: "asc" } },
          // { candidate: { commencementDate: "asc" } },
          { employee: { employeeNo: "asc" } },
          { candidate: { employeeNo: "asc" } },
        ],
        ...(pagination && { skip: pagination.skip, take: pagination.limit }),
      }),
      client.billingTransaction.count({ where: notDeletedWhere }),
    ]);

    return { data, total };
  }

  private revenueReportWhere(categories: BillingCategory[], billingPeriodIds?: string[]): Prisma.BillingTransactionWhereInput {
    return {
      billingCategory: { in: categories },
      ...(billingPeriodIds && { billingPeriodId: { in: billingPeriodIds } }),
      OR: [
        { candidate: { isDeleted: false } },
        { employee: { isDeleted: false } },
      ],
    };
  }

  // Every period when billingPeriodIds is left out
  async findForRevenueReport(categories: BillingCategory[], billingPeriodIds?: string[]) {
    return prisma.billingTransaction.findMany({
      where: this.revenueReportWhere(categories, billingPeriodIds),
      select: {
        billingPeriodId: true,
        divisionCode: true,
        subdivisionCode: true,
        billingCategory: true,
        dependentVisaImmigrationId: true,
        candidate: {
          select: {
            id: true,
            isExpat: true,
            subdivisionCode: true,
            basicSalary: true,
            employees: { select: { id: true, basicSalary: true } },
          },
        },
        employee: { select: { id: true, isExpat: true, subdivisionCode: true, basicSalary: true } },
      },
    });
  }

  // Visa Revenue Report: the revenue report fields plus what splits its headcounts — the billing
  // period, the entry type (LE vs EV) and the employee visas, whose billed RV record gives the
  // RV / RRV validity (utils/rvBilledRecord.util.ts) and whose ids carry the penalties.
  // RVP is billed off the Employee's visas, so a candidate's come from its linked employee.
  async findForVisaRevenueReport(categories: BillingCategory[], billingPeriodIds?: string[]) {
    const visaImmigration = {
      select: {
        id: true,
        relationWithCandidate: true,
        residenceVisaApplicationType: true,
        residenceVisaIssuedDate: true,
        residenceVisaPaymentDate: true,
        residenceVisaValidityPeriod: true,
        previousResidenceVisas: {
          select: {
            issuedDate: true,
            visaPaymentDate: true,
            residenceVisaApplicationType: true,
            residenceVisaValidityPeriod: true,
          },
        },
      },
    };
    return prisma.billingTransaction.findMany({
      where: this.revenueReportWhere(categories, billingPeriodIds),
      select: {
        billingPeriodId: true,
        divisionCode: true,
        subdivisionCode: true,
        billingCategory: true,
        dependentVisaImmigrationId: true,
        billingPeriod: { select: { startDate: true, endDate: true } },
        candidate: {
          select: {
            id: true,
            isExpat: true,
            subdivisionCode: true,
            basicSalary: true,
            entryType: true,
            employees: { select: { id: true, basicSalary: true, entryType: true, visaImmigration } },
          },
        },
        employee: {
          select: { id: true, isExpat: true, subdivisionCode: true, basicSalary: true, entryType: true, visaImmigration },
        },
      },
    });
  }

  async findByCandidateAndPeriod(
    candidateId: string,
    billingPeriodId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingTransaction[]> {
    const client = getPrismaClient(tx);
    return client.billingTransaction.findMany({
      where: { candidateId, billingPeriodId, employee: { isDeleted: false } },
      include: this.defaultIncludes(),
      orderBy: { createdDate: "desc" },
    });
  }

  async create(
    data: Prisma.BillingTransactionCreateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingTransaction> {
    const client = getPrismaClient(tx);
    return client.billingTransaction.create({
      data,
      include: this.defaultIncludes(),
    });
  }

  async update(
    id: string,
    data: Prisma.BillingTransactionUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingTransaction> {
    const client = getPrismaClient(tx);
    return client.billingTransaction.update({
      where: { id },
      data,
      include: this.defaultIncludes(),
    });
  }

  async delete(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<BillingTransaction> {
    const client = getPrismaClient(tx);
    return client.billingTransaction.delete({
      where: { id },
    });
  }

  async exists(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = getPrismaClient(tx);
    const count = await client.billingTransaction.count({ where: { id } });
    return count > 0;
  }

}