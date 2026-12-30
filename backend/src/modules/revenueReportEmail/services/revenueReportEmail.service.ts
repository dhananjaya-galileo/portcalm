import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import {
  revenueReportEmailSubject,
  revenueReportEmailTemplate,
  REVENUE_REPORT_EMAIL_MESSAGE,
} from "../../../templates/revenueReportEmail";
import { Logger } from "../../../utils/logger";
import { BillingCategory } from "../../../../prisma/generated/prisma/client";
import {
  RevenueReportEmailRunStatus,
  RevenueReportEmailTrigger,
} from "../../../../prisma/generated/prisma/enums";
import { BillingService, type RevenueReportCategory } from "../../billing/services/billing.service";
import { BillingApprovalRepository } from "../../billing/repository/billingApproval.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { revenueReportEmailRepository } from "../repositories/revenueReportEmail.repository";
import type {
  ReportRecipient,
  RevenueReportApproval,
  RevenueReportAttachment,
  RevenueReportData,
  RevenueReportType,
} from "../types/revenueReportEmail.types";
import { revenueFileName } from "../utils/revenueReportLayout.util";
import { buildRevenueReportExcel } from "../utils/revenueReportExcel.util";
import { buildRevenueReportPdf } from "../utils/revenueReportPdf.util";
import {
  cutoffInMonth,
  monthLabel,
  nextCutoff,
  previousMonthKey,
} from "../utils/revenueReportSchedule.util";
import type { UpdateRevenueReportEmailSettingInput } from "../validators/revenueReportEmail.schema";

const logger = Logger.getInstance();

// Default stakeholders when the settings are first created
const DEFAULT_STAKEHOLDER_ROLES = [Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.FINANCE_CONTROLLER];
const DEFAULT_CUTOFF_DAY = 2;
const DEFAULT_SEND_TIME = "09:00";
// A scheduled send that failed (after the queue's own retries) is tried again on later checks, up to this many times a month
const MAX_SCHEDULED_ATTEMPTS = 3;
const RECENT_RUNS_LIMIT = 12;

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PDF_MIME = "application/pdf";

const REPORT_CATEGORIES: Record<RevenueReportType, RevenueReportCategory> = {
  HR: BillingCategory.HR_REVENUE,
  VISA: BillingCategory.VISA_REVENUE,
};

export class RevenueReportEmailService {
  private billingService = new BillingService();
  private billingApprovalRepo = new BillingApprovalRepository();
  private userRepo = new UserRepository();
  private sending = false;

  // ─── Settings ───────────────────────────────────────────────────────────────

  private async getOrCreateSetting() {
    const existing = await revenueReportEmailRepository.findSetting();
    if (existing) return existing;
    const finance = await this.userRepo.findActiveNamedContactsByRoles(DEFAULT_STAKEHOLDER_ROLES);
    return revenueReportEmailRepository.createSetting({
      cutoffDay: DEFAULT_CUTOFF_DAY,
      sendTime: DEFAULT_SEND_TIME,
      stakeholderUserIds: finance.map((u) => u.id),
    });
  }

  async getSettings() {
    const setting = await this.getOrCreateSetting();
    const [stakeholders, recentRuns] = await Promise.all([
      this.userRepo.findActiveUserSummariesByIds(setting.stakeholderUserIds),
      revenueReportEmailRepository.findRecentRuns(RECENT_RUNS_LIMIT),
    ]);
    const now = new Date();
    const nextSendAt = nextCutoff(now, setting.cutoffDay, setting.sendTime);
    const lastSent = recentRuns.find((r) => r.status === RevenueReportEmailRunStatus.SUCCESS);

    return {
      isActive: setting.isActive,
      cutoffDay: setting.cutoffDay,
      sendTime: setting.sendTime,
      stakeholders,
      emailMessage: REVENUE_REPORT_EMAIL_MESSAGE,
      nextSendAt,
      nextReportMonth: previousMonthKey(nextSendAt),
      sendNowReportMonth: previousMonthKey(now),
      lastSentAt: lastSent?.sentAt ?? lastSent?.ranAt ?? null,
      recentRuns,
      updatedAt: setting.updatedAt,
    };
  }

  async updateSettings(input: UpdateRevenueReportEmailSettingInput, userId: string) {
    await this.getOrCreateSetting();
    const stakeholderUserIds = [...new Set(input.stakeholderUserIds)];
    const users = await this.userRepo.findActiveUserSummariesByIds(stakeholderUserIds);
    if (users.length !== stakeholderUserIds.length) {
      throw new ErrorHandler("Some selected stakeholders are inactive or no longer exist", 400);
    }
    await revenueReportEmailRepository.updateSetting({
      isActive: input.isActive,
      cutoffDay: input.cutoffDay,
      sendTime: input.sendTime,
      stakeholderUserIds,
      updatedBy: userId,
    });
    return this.getSettings();
  }

  async searchUsers(search: string | undefined) {
    return this.userRepo.searchActiveUserSummaries(search, 20);
  }

  // ─── Sending ────────────────────────────────────────────────────────────────

  async sendNow(userId: string) {
    return this.deliver(RevenueReportEmailTrigger.MANUAL, previousMonthKey(new Date()), userId);
  }

  /**
   * Sends the previous month's report once the cut-off has passed this month. A send missed while
   * the server was down goes out on the next check in the same month.
   */
  async processDue(now: Date = new Date()) {
    const setting = await this.getOrCreateSetting();
    if (!setting.isActive || setting.stakeholderUserIds.length === 0) return null;
    if (now < cutoffInMonth(now, setting.cutoffDay, setting.sendTime)) return null;

    const reportMonth = previousMonthKey(now);
    const runs = await revenueReportEmailRepository.findScheduledRunsForMonth(reportMonth);
    if (runs.some((r) => r.status !== RevenueReportEmailRunStatus.FAILED)) return null;
    if (runs.length >= MAX_SCHEDULED_ATTEMPTS) return null;

    logger.info(`[RevenueReportEmail] Sending scheduled report for ${reportMonth}`);
    return this.deliver(RevenueReportEmailTrigger.SCHEDULED, reportMonth);
  }

  private async deliver(trigger: RevenueReportEmailTrigger, reportMonth: string, triggeredBy?: string) {
    if (this.sending) throw new ErrorHandler("A revenue report email is already being sent. Please try again shortly.", 409);
    this.sending = true;
    try {
      const setting = await this.getOrCreateSetting();
      const stakeholders = await this.userRepo.findActiveUserSummariesByIds(setting.stakeholderUserIds);
      if (stakeholders.length === 0) {
        throw new ErrorHandler("No active stakeholders are selected", 400);
      }

      let attachments: RevenueReportAttachment[];
      try {
        attachments = await this.buildAttachments(reportMonth);
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        logger.error(`[RevenueReportEmail] Report generation failed for ${reportMonth}`, err);
        const run = await revenueReportEmailRepository.createRun({
          reportMonth, trigger, triggeredBy, status: RevenueReportEmailRunStatus.FAILED,
          error: `Report generation failed: ${error}`,
        });
        return run;
      }

      const recipients: ReportRecipient[] = stakeholders.map((u) => ({ userId: u.id, name: u.name, email: u.email }));
      const run = await revenueReportEmailRepository.createRun({
        reportMonth,
        trigger,
        triggeredBy,
        status: RevenueReportEmailRunStatus.QUEUED,
        recipients,
      });

      // One email to every stakeholder; the email worker sends it (as BCC) and marks the run sent or failed
      try {
        const job = await emailQueueService.queueRevenueReportEmail({
          runId: run.id,
          emails: recipients.map((r) => r.email),
          subject: revenueReportEmailSubject(monthLabel(reportMonth)),
          html: revenueReportEmailTemplate(),
          attachments: attachments.map((a) => ({
            filename: a.filename,
            contentBase64: a.content.toString("base64"),
            contentType: a.contentType,
          })),
        });
        return revenueReportEmailRepository.updateRun(run.id, { jobId: job.id ? String(job.id) : null });
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        logger.error(`[RevenueReportEmail] Could not queue the ${reportMonth} report email`, err);
        return revenueReportEmailRepository.updateRun(run.id, {
          status: RevenueReportEmailRunStatus.FAILED,
          error: `Could not add the email to the queue: ${error}`,
        });
      }
    } finally {
      this.sending = false;
    }
  }

  // HR and Visa revenue reports for the month, each as Excel and PDF, with the approvals given so far
  private async buildAttachments(reportMonth: string): Promise<RevenueReportAttachment[]> {
    const files: RevenueReportAttachment[] = [];
    for (const type of ["HR", "VISA"] as RevenueReportType[]) {
      const category = REPORT_CATEGORIES[type];
      const [report, billingReport] = await Promise.all([
        this.billingService.getRevenueReport(category, { billingMonth: reportMonth }) as Promise<RevenueReportData>,
        this.billingService.getRevenueBillingReport(category, { billingMonth: reportMonth }),
      ]);
      const approvals: RevenueReportApproval[] = billingReport
        ? await this.billingApprovalRepo.findByReportId(billingReport.id)
        : [];
      const period = report.reportMeta.reportPeriod;
      const [excel, pdf] = await Promise.all([
        buildRevenueReportExcel(report, approvals, type),
        buildRevenueReportPdf(report, approvals, type),
      ]);
      files.push(
        { filename: revenueFileName(type, period, "xlsx"), content: excel, contentType: XLSX_MIME },
        { filename: revenueFileName(type, period, "pdf"), content: pdf, contentType: PDF_MIME },
      );
    }
    return files;
  }
}

export const revenueReportEmailService = new RevenueReportEmailService();
