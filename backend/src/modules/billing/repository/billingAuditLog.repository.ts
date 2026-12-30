import BillingAuditLogModel from "../models/billingAuditLog.schema";

export const TRACKED_STATS_ACTIONS = [
  "ENGINE_RUN",
  "ENGINE_ENTITY_BILLED",
  "TRANSACTION_CREATED",
  "TRANSACTION_UPDATED",
  "TRANSACTION_DELETED",
];

export interface BillingAuditLogFilters {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  entity?: string;
  billingPeriodId?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  billingCategory?: string;
  candidateId?: string;
  employeeId?: string;
  startDate?: Date;
  endDate?: Date;
}

class BillingAuditLogRepository {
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

    const filter: Record<string, any> = {};

    if (action) filter.action = action.toUpperCase();
    if (entity) filter.entity = entity;
    if (billingPeriodId) filter.billingPeriodId = billingPeriodId;
    if (divisionCode) filter.divisionCode = divisionCode;
    if (subdivisionCode) filter.subdivisionCode = subdivisionCode;
    if (billingCategory) filter.billingCategory = { $regex: billingCategory, $options: "i" };
    if (candidateId) filter.candidateId = candidateId;
    if (employeeId) filter.employeeId = employeeId;

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = startDate;
      if (endDate) filter.createdAt.$lte = endDate;
    }

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { userEmail: { $regex: safeSearch, $options: "i" } },
        { entityEmail: { $regex: safeSearch, $options: "i" } },
        { action: { $regex: safeSearch, $options: "i" } },
        { entity: { $regex: safeSearch, $options: "i" } },
        { divisionCode: { $regex: safeSearch, $options: "i" } },
        { billingCategory: { $regex: safeSearch, $options: "i" } },
      ];
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      BillingAuditLogModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean().exec(),
      BillingAuditLogModel.countDocuments(filter).exec(),
    ]);

    return { data, total };
  }

  async findSnapshotRowsById(id: string): Promise<{ employeeRows: any[]; dependentRows: any[] } | null> {
    const doc = await BillingAuditLogModel.findById(id, {
      "after.employeeRows": 1,
      "after.dependentRows": 1,
    })
      .lean()
      .exec();
    if (!doc) return null;

    const after = (doc as any).after ?? {};
    return {
      employeeRows: Array.isArray(after.employeeRows) ? after.employeeRows : [],
      dependentRows: Array.isArray(after.dependentRows) ? after.dependentRows : [],
    };
  }

  // Number of times a report has been (re)generated — one REPORT_SNAPSHOT per generation
  async countReportSnapshots(billingReportId: string): Promise<number> {
    return BillingAuditLogModel.countDocuments({
      action: "REPORT_SNAPSHOT",
      entity: "BillingReport",
      entityId: billingReportId,
    }).exec();
  }

  async getStats(options: { startDate?: Date; endDate?: Date } = {}) {
    const { startDate, endDate } = options;
    const dateFilter: Record<string, any> = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = startDate;
      if (endDate) dateFilter.createdAt.$lte = endDate;
    }

    // "Today" always reflects the actual current day, independent of the
    // applied date-range filter — mirrors the tool's billing audit stats behavior.
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [byAction, totalCount, todayCount] = await Promise.all([
      BillingAuditLogModel.aggregate([
        { $match: { action: { $in: TRACKED_STATS_ACTIONS }, ...dateFilter } },
        { $group: { _id: "$action", count: { $sum: 1 } } },
      ]),
      BillingAuditLogModel.countDocuments(dateFilter),
      BillingAuditLogModel.countDocuments({ createdAt: { $gte: today } }),
    ]);

    return { byAction, totalCount, todayCount };
  }
}

export default new BillingAuditLogRepository();
