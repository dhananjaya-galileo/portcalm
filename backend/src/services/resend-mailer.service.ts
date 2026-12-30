import { Resend } from "resend";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";
import { SendMailOptions } from "../types/mail.types";

export class ResendMailerService {
  private resend?: Resend;
  private logger: Logger;
  private sender: string;

  constructor() {
    this.logger = Logger.getInstance();

    if (!ENV.RESEND_API_KEY || !ENV.RESEND_SENDER_EMAIL) {
      throw new Error("RESEND_API_KEY / RESEND_SENDER_EMAIL is missing");
    }

    if (ENV.EMAIL_SIMULATE_LOCALLY) {
      this.logger.info("EMAIL_SIMULATE_LOCALLY is true — skipping Resend client initialization");
    } else {
      this.logger.info("Initiating Resend client");
      this.resend = new Resend(ENV.RESEND_API_KEY);
    }

    this.sender = ENV.RESEND_SENDER_NAME
      ? `${ENV.RESEND_SENDER_NAME} <${ENV.RESEND_SENDER_EMAIL}>`
      : ENV.RESEND_SENDER_EMAIL;

    this.logger.info("✅ Resend email service initialized");
  }

  async sendMail(options: SendMailOptions) {
    const { to, subject, html, text, cc, bcc, attachments } = options;

    try {
      const allRecipients = [
        ...new Set<string>([
          ...(Array.isArray(to) ? to : [to]),
          ...(cc ? (Array.isArray(cc) ? cc : [cc]) : []),
          ...(bcc ? (Array.isArray(bcc) ? bcc : [bcc]) : []),
        ]),
      ];

      const results = [];
      for (const recipient of allRecipients) {
        if (ENV.EMAIL_SIMULATE_LOCALLY) {
          this.logger.info(
            `[SIMULATED EMAIL] sender=${this.sender} to=${recipient} subject="${subject}"`,
          );
          results.push({ simulated: true });
          continue;
        }

        const { data, error } = await this.resend!.emails.send({
          from: this.sender,
          to: [recipient],
          subject,
          html,
          text: text || html.replace(/<[^>]+>/g, ""),
          attachments: attachments?.map((att) => ({
            filename: att.filename,
            content: att.content,
            path: att.path || att.href,
            contentType: att.contentType,
            contentId: att.cid,
          })),
        });

        if (error) {
          throw error;
        }

        results.push(data);
      }

      this.logger.info(`Email sent via Resend: ${JSON.stringify(results)}`);
      return results;
    } catch (error) {
      this.logger.error("Error sending email via Resend:", error);
      throw error;
    }
  }
}
