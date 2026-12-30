import { Request } from "express";
import { logAudit, ManualAuditOptions } from "../../audit/hooks/manualAuditHook";
import { Logger } from "../../../utils/logger";
import { reportScheduleRepository } from "../repositories/reportSchedule.repository";
import {
  CreateReportScheduleInput,
  UpdateReportScheduleInput,
} from "../validators/adminReports.schema";
import { calculateNextRunAt } from "../utils/schedule.utils";
import { AdminReportFilters } from "../types/adminReports.types";

const logger = Logger.getInstance();

async function safeAudit(options: ManualAuditOptions): Promise<void> {
  try {
    await logAudit(options);
  } catch (err) {
    logger.warn("Report schedule audit log failed (non-blocking)", err);
  }
}

function getAuditContext(req: Request) {
  const user = (req as Request & { user?: { id: string; email: string; role: string } }).user;
  return {
    userId: user?.id ?? null,
    userEmail: user?.email ?? null,
    role: user?.role ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestPath: req.originalUrl,
    method: req.method,
  };
}

type ScheduleRecord = {
  id: string;
  name: string;
  reportKeys: string[];
  filters: unknown;
  recipients: string[];
  frequency: string;
  cronExpression: string | null;
  scheduledTime: string;
  scheduledDay: number | null;
  timezone: string;
  isActive: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  runs?: Array<{
    id: string;
    status: string;
    rowCount: number | null;
    error: string | null;
    deliveryDetails: unknown;
    ranAt: Date;
  }>;
};

function serializeSchedule(schedule: ScheduleRecord) {
  return {
    id: schedule.id,
    name: schedule.name,
    reportKeys: schedule.reportKeys,
    filters: (schedule.filters ?? {}) as AdminReportFilters,
    recipients: schedule.recipients,
    frequency: schedule.frequency,
    cronExpression: schedule.cronExpression,
    scheduledTime: schedule.scheduledTime,
    scheduledDay: schedule.scheduledDay,
    timezone: schedule.timezone,
    isActive: schedule.isActive,
    lastRunAt: schedule.lastRunAt?.toISOString() ?? null,
    nextRunAt: schedule.nextRunAt?.toISOString() ?? null,
    createdBy: schedule.createdBy,
    updatedBy: schedule.updatedBy,
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
    runs: (schedule.runs ?? []).map((run) => ({
      id: run.id,
      status: run.status,
      rowCount: run.rowCount,
      error: run.error,
      deliveryDetails: run.deliveryDetails ?? null,
      ranAt: run.ranAt.toISOString(),
    })),
  };
}

export class ReportScheduleService {
  async list() {
    const schedules = await reportScheduleRepository.findMany();
    return schedules.map((s) => serializeSchedule(s as ScheduleRecord));
  }

  async getById(id: string) {
    const schedule = await reportScheduleRepository.findById(id);
    if (!schedule) return null;
    return serializeSchedule(schedule as ScheduleRecord);
  }

  async create(req: Request, input: CreateReportScheduleInput) {
    const user = (req as Request & { user: { id: string } }).user;
    const nextRunAt = calculateNextRunAt(
      input.frequency,
      input.scheduledTime,
      input.scheduledDay,
      input.cronExpression,
    );

    const schedule = await reportScheduleRepository.create({
      name: input.name,
      reportKeys: input.reportKeys,
      filters: input.filters ?? {},
      recipients: input.recipients,
      frequency: input.frequency,
      cronExpression: input.cronExpression ?? null,
      scheduledTime: input.scheduledTime,
      scheduledDay: input.scheduledDay ?? null,
      timezone: input.timezone,
      isActive: input.isActive,
      nextRunAt,
      createdBy: user.id,
    });

    const serialized = serializeSchedule({ ...schedule, runs: [] });

    await safeAudit({
      action: "REPORT_SCHEDULE_CREATED",
      entity: "ReportSchedule",
      entityId: schedule.id,
      after: serialized,
      context: getAuditContext(req),
    });

    for (const email of input.recipients) {
      await safeAudit({
        action: "REPORT_SCHEDULE_RECIPIENT_ADDED",
        entity: "ReportSchedule",
        entityId: schedule.id,
        after: { email },
        context: getAuditContext(req),
      });
    }

    return serialized;
  }

  async update(req: Request, id: string, input: UpdateReportScheduleInput) {
    const existing = await reportScheduleRepository.findById(id);
    if (!existing) return null;

    const frequency = input.frequency ?? existing.frequency;
    const scheduledTime = input.scheduledTime ?? existing.scheduledTime;
    const scheduledDay =
      input.scheduledDay !== undefined ? input.scheduledDay : existing.scheduledDay;
    const cronExpression =
      input.cronExpression !== undefined
        ? input.cronExpression
        : existing.cronExpression;

    const nextRunAt = calculateNextRunAt(
      frequency,
      scheduledTime,
      scheduledDay,
      cronExpression,
    );

    await reportScheduleRepository.update(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.reportKeys !== undefined ? { reportKeys: input.reportKeys } : {}),
      ...(input.filters !== undefined ? { filters: input.filters } : {}),
      ...(input.recipients !== undefined ? { recipients: input.recipients } : {}),
      ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
      ...(input.cronExpression !== undefined
        ? { cronExpression: input.cronExpression }
        : {}),
      ...(input.scheduledTime !== undefined
        ? { scheduledTime: input.scheduledTime }
        : {}),
      ...(input.scheduledDay !== undefined ? { scheduledDay: input.scheduledDay } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      nextRunAt,
      updatedBy: (req as Request & { user: { id: string } }).user.id,
    });

    const updated = await reportScheduleRepository.findById(id);
    if (!updated) return null;

    const serialized = serializeSchedule(updated as ScheduleRecord);

    await safeAudit({
      action: "REPORT_SCHEDULE_UPDATED",
      entity: "ReportSchedule",
      entityId: id,
      before: serializeSchedule(existing as ScheduleRecord),
      after: serialized,
      context: getAuditContext(req),
    });

    if (input.recipients) {
      const oldSet = new Set(existing.recipients);
      const newSet = new Set(input.recipients);
      const ctx = getAuditContext(req);

      for (const email of input.recipients) {
        if (!oldSet.has(email)) {
          await safeAudit({
            action: "REPORT_SCHEDULE_RECIPIENT_ADDED",
            entity: "ReportSchedule",
            entityId: id,
            after: { email },
            context: ctx,
          });
        }
      }

      for (const email of existing.recipients) {
        if (!newSet.has(email)) {
          await safeAudit({
            action: "REPORT_SCHEDULE_RECIPIENT_REMOVED",
            entity: "ReportSchedule",
            entityId: id,
            before: { email },
            context: ctx,
          });
        }
      }
    }

    return serialized;
  }

  async toggleActive(req: Request, id: string, isActive: boolean) {
    const existing = await reportScheduleRepository.findById(id);
    if (!existing) return null;

    const nextRunAt = isActive
      ? calculateNextRunAt(
          existing.frequency,
          existing.scheduledTime,
          existing.scheduledDay,
          existing.cronExpression,
        )
      : existing.nextRunAt;

    await reportScheduleRepository.update(id, {
      isActive,
      nextRunAt,
      updatedBy: (req as Request & { user: { id: string } }).user.id,
    });

    const updated = await reportScheduleRepository.findById(id);
    if (!updated) return null;

    const serialized = serializeSchedule(updated as ScheduleRecord);

    await safeAudit({
      action: isActive ? "REPORT_SCHEDULE_ENABLED" : "REPORT_SCHEDULE_DISABLED",
      entity: "ReportSchedule",
      entityId: id,
      before: { isActive: existing.isActive },
      after: { isActive },
      context: getAuditContext(req),
    });

    return serialized;
  }

  async delete(req: Request, id: string) {
    const existing = await reportScheduleRepository.findById(id);
    if (!existing) return false;

    await reportScheduleRepository.delete(id);

    await safeAudit({
      action: "REPORT_SCHEDULE_DELETED",
      entity: "ReportSchedule",
      entityId: id,
      before: serializeSchedule(existing as ScheduleRecord),
      context: getAuditContext(req),
    });

    return true;
  }

  async getDueSchedules(before: Date) {
    return reportScheduleRepository.findMany({ dueBefore: before });
  }

  async markRunComplete(
    scheduleId: string,
    runId: string,
    status: "SUCCESS" | "QUEUED" | "PARTIAL" | "FAILED",
    rowCount?: number,
    error?: string | null,
    deliveryDetails?: unknown,
  ) {
    const schedule = await reportScheduleRepository.findById(scheduleId);
    if (!schedule) return;

    await reportScheduleRepository.updateRun(runId, {
      status,
      rowCount: rowCount ?? null,
      error: error ?? null,
      deliveryDetails: deliveryDetails ?? undefined,
    });

    const nextRunAt = calculateNextRunAt(
      schedule.frequency,
      schedule.scheduledTime,
      schedule.scheduledDay,
      schedule.cronExpression,
      new Date(),
    );

    await reportScheduleRepository.update(scheduleId, {
      lastRunAt: new Date(),
      nextRunAt,
    });
  }
}

export const reportScheduleService = new ReportScheduleService();
