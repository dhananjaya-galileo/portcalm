// Used by the email worker: sends a queued revenue report email and records the outcome.
// Kept apart from revenueReportEmail.service so the worker doesn't load the billing module.
import { mailerService } from "../../../services/mailer.service";
import type { RevenueReportEmailData } from "../../../services/queues/emailQueue.service";
import { Logger } from "../../../utils/logger";
import { RevenueReportEmailRunStatus } from "../../../../prisma/generated/prisma/enums";
import { revenueReportEmailRepository } from "../repositories/revenueReportEmail.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const logger = Logger.getInstance();

export async function sendRevenueReportEmail(data: RevenueReportEmailData): Promise<void> {
  // All stakeholders go in `to`; the mailer delivers them as BCC so no one sees the others
  const result = await mailerService.sendMail({
    to: data.emails,
    subject: data.subject,
    html: data.html,
    attachments: data.attachments.map((a) => ({
      filename: a.filename,
      content: Buffer.from(a.contentBase64, "base64"),
      contentType: a.contentType,
    })),
  });
  if (result && "status" in result && result.status === "skipped") {
    throw new ErrorHandler("All stakeholder emails are on the suppression list", 400);
  }

  await revenueReportEmailRepository.updateRun(data.runId, {
    status: RevenueReportEmailRunStatus.SUCCESS,
    sentAt: new Date(),
    error: null,
  });
}

// Called once the queue has used up every retry
export async function markRevenueReportEmailFailed(runId: string, error: string): Promise<void> {
  try {
    await revenueReportEmailRepository.updateRun(runId, { status: RevenueReportEmailRunStatus.FAILED, error });
  } catch (err) {
    logger.error(`[RevenueReportEmail] Could not mark run ${runId} as failed`, err);
  }
}
