import { config } from "dotenv";
import { ENV } from "../config/env";
import { BrevoMailerService } from "./brevo-mailer.service";
import { ResendMailerService } from "./resend-mailer.service";
import { SendMailOptions } from "../types/mail.types";
import { mailSuppressionService } from "../modules/mailResilience/services/mailSuppression.service";
import { Logger } from "../utils/logger";

config();

const logger = Logger.getInstance();

class MailerService {
  private provider: BrevoMailerService | ResendMailerService;

  constructor() {
    this.provider =
      ENV.EMAIL_PROVIDER === "resend"
        ? new ResendMailerService()
        : new BrevoMailerService();
  }

  async sendMail(options: SendMailOptions) {
    const { sendableEmails, blockedEmails } =
      await mailSuppressionService.filterRecipients(options);

    if (blockedEmails.length > 0 && sendableEmails.length === 0) {
      logger.warn(`sendMail skipped — all recipients suppressed: ${blockedEmails.join(", ")}`);
      return { status: "skipped" as const, reason: "suppressed" as const, blockedEmails };
    }

    if (blockedEmails.length === 0) {
      return this.provider.sendMail(options);
    }

    logger.warn(
      `sendMail proceeding with a partially suppressed recipient list — blocked: ${blockedEmails.join(", ")}; sending to: ${sendableEmails.join(", ")}`,
    );

    // Providers flatten to/cc/bcc into one recipient set anyway (see BrevoMailerService /
    // ResendMailerService), so replacing `to` with the pre-filtered set and dropping cc/bcc
    // is equivalent to filtering each field individually.
    return this.provider.sendMail({ ...options, to: sendableEmails, cc: undefined, bcc: undefined });
  }
}

export const mailerService = new MailerService();