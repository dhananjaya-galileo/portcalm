import { prismaSecondary } from "../../../lib/prismaSecondary";
import { TRACKED_STATS_ACTIONS } from "./billingAuditLog.repository";
import type { BillingAuditLogFilters } from "./billingAuditLog.repository";

class BillingAuditLogPrismaRepository {
  private mapLog(log: any) {
    const { id, ...rest } = log;
    return { _id: id, ...rest };
  }

  async findWithPagination(options: BillingAuditLogFilters = {}) {
    const {
      page = 1,
      limit = 20,
      search,
      action,
      entity,
      billingPeriodId,
      divisionCode,
      subdivisionCode,
      billingCategory,
      candidateId,
      employeeId,
      startDate,
      endDate,
    } = options;

    const where: Record<string, any> = {};

    if (action) where.action = action.toUpperCase();
    if (entity) where.entity = entity;
    if (billingPeriodId) where.billingPeriodId = billingPeriodId;
    if (divisionCode) where.divisionCode = divisionCode;
    if (subdivisionCode) where.subdivisionCode = subdivisionCode;
    if (billingCategory) where.billingCategory = { contains: billingCategory, mode: "insensitive" };
    if (candidateId) where.candidateId = candidateId;
    if (employeeId) where.employeeId = employeeId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    if (search) {
      where.OR = [
        { userEmail: { contains: search, mode: "insensitive" } },
        { entityEmail: { contains: search, mode: "insensitive" } },
        { action: { contains: search, mode: "insensitive" } },
        { entity: { contains: search, mode: "insensitive" } },
        { divisionCode: { contains: search, mode: "insensitive" } },
        { billingCategory: { contains: search, mode: "insensitive" } },
      ];
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      prismaSecondary.billingAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prismaSecondary.billingAuditLog.count({ where }),
    ]);

    return { data: data.map((l: any) => this.mapLog(l)), total };
  }

  async findSnapshotRowsById(id: string): Promise<{ employeeRows: any[]; dependentRows: any[] } | null> {
    const log = await prismaSecondary.billingAuditLog.findUnique({
      where: { id },
      select: { after: true },
    });
    if (!log) return null;

    const after = (log.after as any) ?? {};
    return {
      employeeRows: Array.isArray(after.employeeRows) ? after.employeeRows : [],
      dependentRows: Array.isArray(after.dependentRows) ? after.dependentRows : [],
    };
  }

  // Number of times a report has been (re)generated — one REPORT_SNAPSHOT per generation
  async countReportSnapshots(billingReportId: string): Promise<number> {
    return prismaSecondary.billingAuditLog.count({
      where: { action: "REPORT_SNAPSHOT", entity: "BillingReport", entityId: billingReportId },
    });
  }

  async getStats(options: { startDate?: Date; endDate?: Date } = {}) {
    const { startDate, endDate } = options;
    const dateWhere: Record<string, any> = {};
    if (startDate || endDate) {
      dateWhere.createdAt = {};
      if (startDate) dateWhere.createdAt.gte = startDate;
      if (endDate) dateWhere.createdAt.lte = endDate;
    }

    // "Today" always reflects the actual current day, independent of the
    // applied date-range filter — mirrors the tool's billing audit stats behavior.
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [byActionRaw, totalCount, todayCount] = await Promise.all([
      prismaSecondary.billingAuditLog.groupBy({
        by: ["action"],
        _count: { action: true },
        where: { action: { in: TRACKED_STATS_ACTIONS }, ...dateWhere },
      }),
      prismaSecondary.billingAuditLog.count({ where: dateWhere }),
      prismaSecondary.billingAuditLog.count({
        where: { createdAt: { gte: today } },
      }),
    ]);

    const byAction = byActionRaw.map((r: any) => ({
      _id: r.action,
      count: r._count.action,
    }));

    return { byAction, totalCount, todayCount };
  }
}

export default new BillingAuditLogPrismaRepository();
