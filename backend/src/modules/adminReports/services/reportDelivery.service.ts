import { ENV } from "../../../config/env";
import { logAudit, ManualAuditOptions } from "../../audit/hooks/manualAuditHook";
import { Logger } from "../../../utils/logger";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { reportScheduleRepository } from "../repositories/reportSchedule.repository";
import { reportExportService } from "./reportExport.service";
import { reportScheduleService } from "./reportSchedule.service";
import { sendReportDeliveryEmail } from "./reportEmailSender.service";
import {
  ADMIN_REPORT_DEFINITIONS,
  AdminReportFilters,
  AdminReportKey,
} from "../types/adminReports.types";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const logger = Logger.getInstance();

export type RecipientDeliveryResult = {
  email: string;
  status: "SENT" | "QUEUED" | "FAILED";
  error?: string;
  jobId?: string;
};

export type DeliverScheduleResult = {
  success: boolean;
  rowCount: number;
  runId: string;
  deliveryMode: "immediate" | "queued";
  recipients: RecipientDeliveryResult[];
  sentCount: number;
  queuedCount: number;
  failedCount: number;
  message: string;
};

async function safeAudit(options: ManualAuditOptions): Promise<void> {
  try {
    await logAudit(options);
  } catch (err) {
    logger.warn("Report delivery audit log failed (non-blocking)", err);
  }
}

type RunStatus = "SUCCESS" | "QUEUED" | "PARTIAL" | "FAILED";

function parseDeliveryDetails(raw: unknown): RecipientDeliveryResult[] {
  if (!Array.isArray(raw)) return [];
  return raw as RecipientDeliveryResult[];
}

function computeRunStatus(details: RecipientDeliveryResult[]): RunStatus {
  if (details.length === 0) return "FAILED";

  const hasQueued = details.some((d) => d.status === "QUEUED");
  const sentCount = details.filter((d) => d.status === "SENT").length;
  const failedCount = details.filter((d) => d.status === "FAILED").length;

  if (sentCount === details.length) return "SUCCESS";
  if (failedCount === details.length) return "FAILED";
  if (hasQueued && failedCount === 0) return "QUEUED";
  return "PARTIAL";
}

function buildRunError(details: RecipientDeliveryResult[]): string | null {
  const failures = details.filter((d) => d.status === "FAILED");
  if (failures.length === 0) return null;
  return failures.map((r) => `${r.email}: ${r.error ?? "Delivery failed"}`).join("; ");
}

function buildResultMessage(
  mode: "immediate" | "queued",
  sent: number,
  queued: number,
  failed: number,
  total: number,
): string {
  if (failed === total) {
    return mode === "immediate"
      ? "All emails failed to send. Check Email Delivery Status below."
      : "Could not queue any emails. Check Redis and the email worker.";
  }
  if (failed > 0) {
    return `${sent + queued}/${total} processed, ${failed} failed. See delivery details.`;
  }
  if (mode === "queued") {
    return `${queued} email(s) queued. They will send when the email worker is running.`;
  }
  return `${sent} email(s) sent successfully.`;
}

export class ReportDeliveryService {
  async deliverSchedule(
    scheduleId: string,
    triggeredBy?: { userId: string; userEmail?: string; role?: string; ip?: string },
    options?: { waitForDelivery?: boolean },
  ): Promise<DeliverScheduleResult> {
    if (!ENV.ENABLE_REPORT_SCHEDULE_EMAIL) {
      throw new ErrorHandler(
        "Report schedule email delivery is disabled. Set ENABLE_REPORT_SCHEDULE_EMAIL=true to enable.",
       400);
    }

    const waitForDelivery = options?.waitForDelivery ?? false;
    const deliveryMode = waitForDelivery ? "immediate" : "queued";

    const schedule = await reportScheduleRepository.findById(scheduleId);
    if (!schedule) {
      throw new ErrorHandler("Schedule not found", 404);
    }

    const run = await reportScheduleRepository.createRun({
      schedule: { connect: { id: scheduleId } },
      status: "PENDING",
    });

    try {
      const filters = (schedule.filters ?? {}) as AdminReportFilters;
      const reportKeys = schedule.reportKeys as AdminReportKey[];

      const { buffer, rowCount, filename } =
        await reportExportService.generateWorkbook(reportKeys, filters);

      const reportLabels = reportKeys
        .map(
          (k) =>
            ADMIN_REPORT_DEFINITIONS.find((d) => d.key === k)?.label ?? k,
        )
        .join(", ");

      const recipientResults: RecipientDeliveryResult[] = [];

      for (const recipient of schedule.recipients) {
        const payload = {
          email: recipient,
          scheduleName: schedule.name,
          reportNames: reportLabels,
          attachmentBuffer: buffer.toString("base64"),
          attachmentFilename: filename,
          attachmentMimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          runId: run.id,
        };

        try {
          if (waitForDelivery) {
            await sendReportDeliveryEmail(payload);
            recipientResults.push({ email: recipient, status: "SENT" });
          } else {
            const job = await emailQueueService.queueReportDelivery(payload);
            recipientResults.push({
              email: recipient,
              status: "QUEUED",
              jobId: job.id ? String(job.id) : undefined,
            });
          }
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          recipientResults.push({ email: recipient, status: "FAILED", error });
        }
      }

      const sentCount = recipientResults.filter((r) => r.status === "SENT").length;
      const queuedCount = recipientResults.filter((r) => r.status === "QUEUED").length;
      const failedCount = recipientResults.filter((r) => r.status === "FAILED").length;
      const total = recipientResults.length;

      let runStatus: "SUCCESS" | "QUEUED" | "PARTIAL" | "FAILED";
      if (failedCount === total) {
        runStatus = "FAILED";
      } else if (failedCount > 0) {
        runStatus = "PARTIAL";
      } else if (queuedCount > 0) {
        runStatus = "QUEUED";
      } else {
        runStatus = "SUCCESS";
      }

      const message = buildResultMessage(
        deliveryMode,
        sentCount,
        queuedCount,
        failedCount,
        total,
      );

      const runError =
        failedCount > 0
          ? recipientResults
              .filter((r) => r.status === "FAILED")
              .map((r) => `${r.email}: ${r.error}`)
              .join("; ")
          : null;

      await reportScheduleService.markRunComplete(
        scheduleId,
        run.id,
        runStatus,
        rowCount,
        runError,
        recipientResults,
      );

      await safeAudit({
        action:
          failedCount === total
            ? "REPORT_GENERATION_FAILED"
            : "REPORT_GENERATED",
        entity: "ReportSchedule",
        entityId: scheduleId,
        after: {
          scheduleName: schedule.name,
          reportKeys,
          rowCount,
          deliveryMode,
          recipients: recipientResults,
          triggeredBy: triggeredBy?.userId ?? "system",
        },
        context: triggeredBy
          ? {
              userId: triggeredBy.userId,
              userEmail: triggeredBy.userEmail ?? null,
              role: triggeredBy.role ?? null,
              ipAddress: triggeredBy.ip ?? null,
            }
          : {
              userId: "system",
              userEmail: "system@sonar",
              role: "SYSTEM",
            },
      });

      return {
        success: failedCount === 0,
        rowCount,
        runId: run.id,
        deliveryMode,
        recipients: recipientResults,
        sentCount,
        queuedCount,
        failedCount,
        message,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await reportScheduleService.markRunComplete(
        scheduleId,
        run.id,
        "FAILED",
        undefined,
        message,
        [],
      );

      await safeAudit({
        action: "REPORT_GENERATION_FAILED",
        entity: "ReportSchedule",
        entityId: scheduleId,
        after: { error: message },
        context: {
          userId: "system",
          userEmail: "system@sonar",
          role: "SYSTEM",
        },
      });

      throw err;
    }
  }

  async markRecipientDeliveryOutcome(
    runId: string,
    email: string,
    outcome: "SENT" | "FAILED",
    error?: string,
  ) {
    const run = await reportScheduleRepository.findRunById(runId);
    if (!run) {
      logger.warn(`Report schedule run not found for delivery update: ${runId}`);
      return;
    }

    const details = parseDeliveryDetails(run.deliveryDetails);
    if (details.length === 0) {
      logger.warn(`No delivery details on run ${runId} — skipping status update`);
      return;
    }

    let updated = false;
    const nextDetails = details.map((entry) => {
      if (entry.email !== email) return entry;
      updated = true;
      if (outcome === "SENT") {
        return { email: entry.email, status: "SENT" as const, jobId: entry.jobId };
      }
      return {
        email: entry.email,
        status: "FAILED" as const,
        jobId: entry.jobId,
        error: error ?? "Delivery failed",
      };
    });

    if (!updated) {
      logger.warn(`Recipient ${email} not found on run ${runId}`);
      return;
    }

    const runStatus = computeRunStatus(nextDetails);

    await reportScheduleRepository.updateRun(runId, {
      status: runStatus,
      deliveryDetails: nextDetails,
      error: buildRunError(nextDetails),
    });

    logger.info(
      `Report delivery run ${runId} updated: ${email} -> ${outcome}, run status -> ${runStatus}`,
    );
  }

  async processDueSchedules() {
    if (!ENV.ENABLE_REPORT_SCHEDULE_EMAIL) {
      return [];
    }

    const due = await reportScheduleService.getDueSchedules(new Date());
    const results: Array<{ scheduleId: string; success: boolean; error?: string }> =
      [];

    for (const schedule of due) {
      try {
        const result = await this.deliverSchedule(schedule.id, undefined, {
          waitForDelivery: false,
        });
        results.push({ scheduleId: schedule.id, success: result.success });
      } catch (err) {
        results.push({
          scheduleId: schedule.id,
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return results;
  }
}

export const reportDeliveryService = new ReportDeliveryService();
