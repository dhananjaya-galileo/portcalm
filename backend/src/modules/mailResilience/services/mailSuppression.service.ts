import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BrevoClient } from "@getbrevo/brevo";
import { ENV } from "../../../config/env";
import { Logger } from "../../../utils/logger";
import { SendMailOptions } from "../../../types/mail.types";
import { MailSuppressionRepository } from "../repositories/mailSuppression.repository";
import { mapProviderReason } from "../utils/mailProviderReasonMap";
import {
  MailSuppressionReason,
  MailSuppressionSource,
} from "../../../../prisma/generated/prisma/client";

// Lower index = less severe. A later event never downgrades an already-recorded more
// severe reason — e.g. a stray soft_bounce webhook after a hard_bounce stays HARD_BOUNCE.
const SEVERITY_ORDER: MailSuppressionReason[] = [
  "SOFT_BOUNCE",
  "SUPPRESSED",
  "INVALID",
  "BLOCKED",
  "COMPLAINT",
  "HARD_BOUNCE",
];

function severityOf(reason: MailSuppressionReason): number {
  return SEVERITY_ORDER.indexOf(reason);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class MailSuppressionService extends BaseService {
  private repository = new MailSuppressionRepository();
  private logger = Logger.getInstance();

  /**
   * The choke-point check, called by MailerService.sendMail() before every send. Inspects the
   * ORIGINAL to/cc/bcc from the caller — must run before BrevoMailerService's internal
   * `to:[sender], bcc:[...]` rewrite, or it would only ever see the sender's own address.
   */
  async filterRecipients(options: SendMailOptions): Promise<{
    sendableEmails: string[];
    blockedEmails: string[];
  }> {
    const all = [
      ...new Set(
        [
          ...(Array.isArray(options.to) ? options.to : [options.to]),
          ...(options.cc ? (Array.isArray(options.cc) ? options.cc : [options.cc]) : []),
          ...(options.bcc ? (Array.isArray(options.bcc) ? options.bcc : [options.bcc]) : []),
        ].map(normalizeEmail),
      ),
    ];

    if (all.length === 0) return { sendableEmails: [], blockedEmails: [] };

    const blockedRows = await this.repository.findActiveBlockingByEmails(all);
    const blockedEmails = blockedRows.map((r) => r.email);
    const blockedSet = new Set(blockedEmails);
    const sendableEmails = all.filter((email) => !blockedSet.has(email));

    return { sendableEmails, blockedEmails };
  }

  async recordSuppressionEvent(input: {
    email: string;
    reason: MailSuppressionReason;
    source: MailSuppressionSource;
    rawEventType?: string;
    rawPayload?: unknown;
  }) {
    const email = normalizeEmail(input.email);
    const existing = await this.repository.findByEmail(email);

    if (!existing) {
      return this.repository.create({
        email,
        reason: input.reason,
        source: input.source,
        rawEventType: input.rawEventType,
        rawPayload: input.rawPayload as any,
      });
    }

    const shouldUpgradeReason = severityOf(input.reason) >= severityOf(existing.reason);

    return this.repository.updateHit(email, {
      reason: shouldUpgradeReason ? input.reason : undefined,
      source: input.source,
      rawEventType: input.rawEventType,
      rawPayload: input.rawPayload as any,
      active: true,
    });
  }

  async reactivate(email: string, actorUserId?: string) {
    const normalized = normalizeEmail(email);
    const existing = await this.repository.findByEmail(normalized);
    this.ensureExists(existing, "No suppression record found for this email");

    this.logger.info(
      `Mail suppression reactivated for ${normalized} by ${actorUserId ?? "webhook/system"}`,
    );
    return this.repository.setActive(normalized, false);
  }

  async promoteToBlocking(email: string, actorUserId?: string) {
    const normalized = normalizeEmail(email);
    const existing = await this.repository.findByEmail(normalized);
    this.ensureExists(existing, "No suppression record found for this email");

    if (existing!.reason !== "SOFT_BOUNCE") {
      throw new ErrorHandler("Only a SOFT_BOUNCE record can be manually promoted", 400);
    }

    this.logger.info(`Mail suppression promoted to blocking for ${normalized} by ${actorUserId ?? "system"}`);
    return this.repository.updateHit(normalized, {
      reason: "BLOCKED",
      source: "MANUAL",
      active: true,
    });
  }

  async listSuppressions(
    page: number,
    limit: number,
    filter?: { email?: string; active?: boolean },
  ) {
    const { skip } = this.getPaginationParams({ page, limit });
    const where: any = {};
    if (filter?.email) where.email = { contains: normalizeEmail(filter.email) };
    if (filter?.active !== undefined) where.active = filter.active;

    const [items, totalCount] = await Promise.all([
      this.repository.findAll({ skip, take: limit, where }),
      this.repository.count(where),
    ]);

    return { items, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  /**
   * Backfill from Brevo's existing blocked-contacts list. Idempotent — upserts on the unique
   * `email` column, so running this twice produces the same row count.
   *
   * Resend has no equivalent list/poll endpoint at all — nothing to backfill from there. That
   * gap is intentional and will only matter once a future change adds Resend support.
   */
  async backfillFromBrevo(): Promise<{ pagesProcessed: number; upserted: number }> {
    if (!ENV.BREVO_API_KEY) {
      throw new ErrorHandler("BREVO_API_KEY is not configured", 500);
    }

    const brevo = new BrevoClient({ apiKey: ENV.BREVO_API_KEY });
    const limit = 100;
    let offset = 0;
    let pagesProcessed = 0;
    let upserted = 0;

    while (true) {
      const response = await brevo.transactionalEmails.getTransacBlockedContacts({
        limit,
        offset,
      });
      pagesProcessed += 1;

      const contacts = response.contacts ?? [];
      if (contacts.length === 0) break;

      for (const contact of contacts) {
        const mapped = mapProviderReason("brevo", contact.reason?.code ?? "unknown");
        if ("reactivate" in mapped && mapped.reactivate) continue; // backfill never reactivates
        await this.recordSuppressionEvent({
          email: contact.email,
          reason: mapped.reason,
          source: "BACKFILL",
          rawEventType: mapped.rawEventType,
          rawPayload: contact,
        });
        upserted += 1;
      }

      if (contacts.length < limit) break;
      offset += limit;
    }

    this.logger.info(
      `Brevo suppression backfill complete: ${pagesProcessed} pages, ${upserted} rows upserted`,
    );
    return { pagesProcessed, upserted };
  }
}

export const mailSuppressionService = new MailSuppressionService();
