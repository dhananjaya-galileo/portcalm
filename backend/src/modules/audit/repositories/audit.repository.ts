import AuditLog from "../models/auditLog.schema";
import type { UpdateQuery } from "mongoose";
import { InferSchemaType } from "mongoose";

type AuditLogDocument = InferSchemaType<typeof AuditLog.schema>;

export const TRACKED_STATS_ACTIONS = ["CREATE", "UPDATE", "DELETE"];

export interface AuditLogQueryOptions {
  page?: number;
  limit?: number;
  entity?: string;
  action?: string;
  userId?: string;
  userEmail?: string;
  role?: string;
  startDate?: Date;
  endDate?: Date;
  search?: string;
}

class AuditLogRepository {
  async create(data: Partial<AuditLogDocument>): Promise<AuditLogDocument> {
    const log = new AuditLog(data);
    return log.save();
  }

  async findById(id: string): Promise<AuditLogDocument | null> {
    return AuditLog.findById(id).exec();
  }

  async findWithPagination(options: AuditLogQueryOptions) {
    const {
      page = 1,
      limit = 20,
      entity,
      action,
      userId,
      userEmail,
      role,
      startDate,
      endDate,
      search,
    } = options;

    const filter: Record<string, any> = {};

    if (entity) filter.entity = entity;
    if (action) filter.action = action.toUpperCase();
    if (userId) filter.userId = userId;
    if (role) filter.role = role;

    if (userEmail) {
      const safeEmail = userEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.userEmail = { $regex: safeEmail, $options: "i" };
    }

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = startDate;
      if (endDate) filter.createdAt.$lte = endDate;
    }

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { userEmail: { $regex: safeSearch, $options: "i" } },
        { entity: { $regex: safeSearch, $options: "i" } },
        { entityId: { $regex: safeSearch, $options: "i" } },
        { requestPath: { $regex: safeSearch, $options: "i" } },
        { action: { $regex: safeSearch, $options: "i" } },
      ];
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).exec(),
      AuditLog.countDocuments(filter).exec(),
    ]);

    return { data, total };
  }

  async getStats(options: { startDate?: Date; endDate?: Date } = {}) {
    const { startDate, endDate } = options;
    const dateFilter: Record<string, any> = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = startDate;
      if (endDate) dateFilter.createdAt.$lte = endDate;
    }

    const [byAction, byEntity, totalCount] = await Promise.all([
      AuditLog.aggregate([
        { $match: { action: { $in: TRACKED_STATS_ACTIONS }, ...dateFilter } },
        { $group: { _id: "$action", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      AuditLog.aggregate([
        { $match: dateFilter },
        { $group: { _id: "$entity", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      AuditLog.countDocuments(dateFilter),
    ]);

    // "Today" always reflects the actual current day, independent of the
    // applied date-range filter — mirrors the tool's audit stats behavior.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayCount = await AuditLog.countDocuments({ createdAt: { $gte: today } });

    return { byAction, byEntity, totalCount, todayCount };
  }

  async getDistinctEmails(search?: string): Promise<string[]> {
    const filter: any = { userEmail: { $ne: null } };
    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.userEmail = { $regex: safeSearch, $options: "i" };
    }
    const emails = await AuditLog.distinct("userEmail", filter);
    return (emails as string[]).filter(Boolean).sort().slice(0, 50);
  }

  async findAll(): Promise<AuditLogDocument[]> {
    return AuditLog.find().sort({ createdAt: -1 }).exec();
  }

  async findByFilter(filter: Partial<AuditLogDocument>): Promise<AuditLogDocument[]> {
    return AuditLog.find(filter).sort({ createdAt: -1 }).exec();
  }

  async updateById(
    id: string,
    update: UpdateQuery<AuditLogDocument>
  ): Promise<AuditLogDocument | null> {
    return AuditLog.findByIdAndUpdate(id, update, { new: true }).exec();
  }

  async findByUserIdOrEntityIds(opts: {
    userId: string;
    entityIds: string[];
    limit?: number;
  }) {
    const { userId, entityIds, limit = 200 } = opts;
    const filter: Record<string, any> = {
      $or: [
        { userId },
        ...(entityIds.length > 0 ? [{ entityId: { $in: entityIds } }] : []),
      ],
    };
    return AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).exec();
  }

  async deleteById(id: string): Promise<AuditLogDocument | null> {
    return AuditLog.findByIdAndDelete(id).exec();
  }
}

export default new AuditLogRepository();