import { BrevoClient } from "@getbrevo/brevo";
import * as fs from "fs";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";
import { EmailAttachment, SendMailOptions } from "../types/mail.types";

function parseEmailAddress(email: string): { email: string; name?: string } {
  const match = email.match(/^(.+?)\s*<(.+?)>$/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  return { email: email.trim() };
}

function toEmailArray(
  addresses: string | string[]
): Array<{ email: string; name?: string }> {
  const arr = Array.isArray(addresses) ? addresses : [addresses];
  return arr.map(parseEmailAddress);
}

export class BrevoMailerService {
  private brevo?: BrevoClient;
  private logger: Logger;
  private sender: { email: string; name?: string };

  constructor() {
    this.logger = Logger.getInstance();

    if (!ENV.BREVO_API_KEY) {
      throw new Error("BREVO_API_KEY is missing");
    }

    if (ENV.EMAIL_SIMULATE_LOCALLY) {
      this.logger.info("EMAIL_SIMULATE_LOCALLY is true — skipping Brevo client initialization");
    } else {
      this.logger.info("Initiating Brevo client");
      this.brevo = new BrevoClient({
        apiKey: ENV.BREVO_API_KEY,
        timeoutInSeconds: 30,
        maxRetries: 3,
      });
    }

    this.sender = {
      email: ENV.BREVO_SENDER_EMAIL,
      name: ENV.BREVO_SENDER_NAME,
    };

    this.logger.info("✅ Brevo v4 email service initialized");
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

      const attachment = attachments?.map((att: EmailAttachment) => {
        if (att.href) {
          return { url: att.href, name: att.filename };
        }
        if (att.content) {
          const content =
            att.content instanceof Buffer
              ? att.content.toString("base64")
              : Buffer.from(att.content).toString("base64");

          return {
            content,
            name: att.filename,
            contentType: att.contentType,
            cid: att.cid,
          };
        }
        if (att.path) {
          const content = fs.readFileSync(att.path).toString("base64");
          return {
            content,
            name: att.filename,
            contentType: att.contentType,
            cid: att.cid,
          };
        }
        return { name: att.filename };
      });

      if (ENV.EMAIL_SIMULATE_LOCALLY) {
        for (const recipient of allRecipients) {
          this.logger.info(
            `[SIMULATED EMAIL] sender=${this.sender.email} to=${recipient} subject="${subject}"`,
          );
        }
        return { simulated: true, recipientCount: allRecipients.length };
      }

      // messageVersions sends each recipient their own isolated copy (no one sees another
      // recipient's address) in a single API call instead of one sendTransacEmail per recipient.
      const result = await this.brevo!.transactionalEmails.sendTransacEmail({
        sender: this.sender,
        subject,
        htmlContent: html,
        textContent: text || html.replace(/<[^>]+>/g, ""),
        attachment,
        messageVersions: allRecipients.map((recipient) => ({
          to: toEmailArray(recipient),
        })),
      });

      this.logger.info(`Email sent via Brevo: ${JSON.stringify(result)}`);
      return result;
    } catch (error) {
      this.logger.error("Error sending email via Brevo:", error);
      throw error;
    }
  }
}
