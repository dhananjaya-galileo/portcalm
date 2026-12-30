import { prismaSecondary } from "../../../lib/prismaSecondary";
import { TRACKED_STATS_ACTIONS } from "./audit.repository";
import type { AuditLogQueryOptions } from "./audit.repository";

class AuditLogPrismaRepository {
  private mapLog(log: any) {
    const { id, ...rest } = log;
    return { _id: id, ...rest };
  }

  async create(data: {
    userId?: string | null;
    userEmail?: string | null;
    role?: string | null;
    action?: string | null;
    entity?: string | null;
    entityId?: string | null;
    before?: unknown;
    after?: unknown;
    ipAddress?: string | null;
    userAgent?: string | null;
    requestPath?: string | null;
    method?: string | null;
    deviceInfo?: unknown;
    location?: unknown;
    createdAt?: Date;
  }) {
    return prismaSecondary.auditLog.create({
      data: {
        userId: data.userId ?? null,
        userEmail: data.userEmail ?? null,
        role: data.role ?? null,
        action: data.action ?? null,
        entity: data.entity ?? null,
        entityId: data.entityId ?? null,
        before: data.before ?? undefined,
        after: data.after ?? undefined,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent ?? null,
        requestPath: data.requestPath ?? null,
        method: data.method ?? null,
        deviceInfo: data.deviceInfo ?? undefined,
        location: data.location ?? undefined,
      },
    });
  }

  async findById(id: string) {
    const log = await prismaSecondary.auditLog.findUnique({ where: { id } });
    return log ? this.mapLog(log) : null;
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

    const where: Record<string, any> = {};

    if (entity) where.entity = entity;
    if (action) where.action = action.toUpperCase();
    if (userId) where.userId = userId;
    if (role) where.role = role;
    if (userEmail)
      where.userEmail = { contains: userEmail, mode: "insensitive" };

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    if (search) {
      where.OR = [
        { userEmail: { contains: search, mode: "insensitive" } },
        { entity: { contains: search, mode: "insensitive" } },
        { entityId: { contains: search, mode: "insensitive" } },
        { requestPath: { contains: search, mode: "insensitive" } },
        { action: { contains: search, mode: "insensitive" } },
      ];
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      prismaSecondary.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prismaSecondary.auditLog.count({ where }),
    ]);

    return { data: data.map((l: any) => this.mapLog(l)), total };
  }

  async getStats(options: { startDate?: Date; endDate?: Date } = {}) {
    const { startDate, endDate } = options;
    const dateWhere: Record<string, any> = {};
    if (startDate || endDate) {
      dateWhere.createdAt = {};
      if (startDate) dateWhere.createdAt.gte = startDate;
      if (endDate) dateWhere.createdAt.lte = endDate;
    }

    const [byActionRaw, byEntityRaw, totalCount] = await Promise.all([
      prismaSecondary.auditLog.groupBy({
        by: ["action"],
        _count: { action: true },
        where: { action: { in: TRACKED_STATS_ACTIONS }, ...dateWhere },
        orderBy: { _count: { action: "desc" } },
      }),
      prismaSecondary.auditLog.groupBy({
        by: ["entity"],
        _count: { entity: true },
        where: dateWhere,
        orderBy: { _count: { entity: "desc" } },
      }),
      prismaSecondary.auditLog.count({ where: dateWhere }),
    ]);

    // "Today" always reflects the actual current day, independent of the
    // applied date-range filter — mirrors the tool's audit stats behavior.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayCount = await prismaSecondary.auditLog.count({
      where: { createdAt: { gte: today } },
    });

    const byAction = byActionRaw.map((r: any) => ({
      _id: r.action,
      count: r._count.action,
    }));
    const byEntity = byEntityRaw.map((r: any) => ({
      _id: r.entity,
      count: r._count.entity,
    }));

    return { byAction, byEntity, totalCount, todayCount };
  }

  async getDistinctEmails(search?: string): Promise<string[]> {
    const where: any = { userEmail: { not: null } };
    if (search) where.userEmail = { contains: search, mode: "insensitive" };
    const results = await prismaSecondary.auditLog.findMany({
      where,
      select: { userEmail: true },
      distinct: ["userEmail"],
      take: 50,
      orderBy: { userEmail: "asc" },
    });
    return results.map((r: any) => r.userEmail).filter(Boolean) as string[];
  }

  async findAll() {
    const logs = await prismaSecondary.auditLog.findMany({
      orderBy: { createdAt: "desc" },
    });
    return logs.map((l: any) => this.mapLog(l));
  }

  async findByFilter(filter: {
    userId?: string | null;
    userEmail?: string | null;
    role?: string | null;
    action?: string | null;
    entity?: string | null;
    entityId?: string | null;
  }) {
    const where: Record<string, any> = {};
    if (filter.userId) where.userId = filter.userId;
    if (filter.userEmail) where.userEmail = filter.userEmail;
    if (filter.role) where.role = filter.role;
    if (filter.action) where.action = filter.action;
    if (filter.entity) where.entity = filter.entity;
    if (filter.entityId) where.entityId = filter.entityId;

    const logs = await prismaSecondary.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return logs.map((l: any) => this.mapLog(l));
  }

  async findByUserIdOrEntityIds(opts: {
    userId: string;
    entityIds: string[];
    limit?: number;
  }) {
    const { userId, entityIds, limit = 200 } = opts;
    const logs = await prismaSecondary.auditLog.findMany({
      where: {
        OR: [
          { userId },
          ...(entityIds.length > 0 ? [{ entityId: { in: entityIds } }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return logs.map((l: any) => this.mapLog(l));
  }

  async deleteById(id: string) {
    return prismaSecondary.auditLog.delete({ where: { id } });
  }
}

export default new AuditLogPrismaRepository();
