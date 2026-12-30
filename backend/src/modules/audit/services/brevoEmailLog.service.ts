import { BrevoClient, Brevo } from "@getbrevo/brevo";
import { ENV } from "../../../config/env";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export interface GetEmailLogsParams {
  offset: number;
  limit: number;
  email?: string;
  event?: string;
  startDate?: string;
  endDate?: string;
}

// Safety cap on how many raw Brevo pages we'll scan to fill one page of
// sender-matched results, so a low match-rate can't turn one request into
// an unbounded number of upstream API calls.
const MAX_FETCH_ATTEMPTS = 5;
const RAW_BATCH_SIZE = 100;

export class BrevoEmailLogService {
  private brevo: BrevoClient;

  constructor() {
    this.brevo = new BrevoClient({
      apiKey: ENV.BREVO_API_KEY,
      timeoutInSeconds: 30,
      maxRetries: 3,
    });
  }

  /**
   * Brevo's event report has no "sender" filter param, so results are
   * restricted to our own sender (ENV.BREVO_SENDER_EMAIL) after fetching —
   * the Brevo account is shared with other, unrelated systems.
   *
   * Because filtering happens after the fact, raw offset/limit paging from
   * Brevo doesn't line up with "page N of matched results" — a raw page can
   * yield anywhere from 0 to `limit` matches. So this walks raw pages
   * starting at `offset`, consuming them one event at a time, until it has
   * collected `limit` matches (or run out of raw data / attempts), and
   * returns the exact raw cursor position (`nextOffset`) to resume from.
   */
  async getEmailLogs(params: GetEmailLogsParams) {
    const { offset, limit, email, event, startDate, endDate } = params;
    const dateParams =
      startDate && endDate ? { startDate, endDate } : { days: 30 };

    let cursor = offset;
    let exhausted = false;
    const collected: Brevo.GetEmailEventReportResponse.Events.Item[] = [];

    for (let attempt = 0; attempt < MAX_FETCH_ATTEMPTS && collected.length < limit; attempt++) {
      const response = await this.brevo.transactionalEmails.getEmailEventReport({
        limit: RAW_BATCH_SIZE,
        offset: cursor,
        email,
        event: event as Brevo.GetEmailEventReportRequestEvent | undefined,
        sort: "desc",
        ...dateParams,
      });

      const batch = response.events ?? [];
      if (batch.length === 0) {
        exhausted = true;
        break;
      }

      for (const ev of batch) {
        cursor += 1;
        if (ev.from === ENV.BREVO_SENDER_EMAIL) {
          collected.push(ev);
          if (collected.length === limit) break;
        }
      }

      if (batch.length < RAW_BATCH_SIZE) {
        exhausted = true;
        break;
      }
    }

    return {
      data: collected,
      pagination: {
        limit,
        nextOffset: cursor,
        hasMore: !exhausted,
      },
    };
  }

  /**
   * Full content of one sent email (HTML body, subject, and its own event
   * timeline) — the same detail view Brevo's own dashboard shows when you
   * open a single log entry.
   *
   * The event report only gives us `messageId` (the SMTP Message-ID), but
   * `getTransacEmailContent` needs Brevo's own `uuid` for that send — a
   * different identifier. So this first resolves `messageId` -> `uuid` via
   * `getTransacEmailsList`, then fetches the content with that `uuid`.
   */
  async getEmailContent(messageId: string) {
    const list = await this.brevo.transactionalEmails.getTransacEmailsList({ messageId });
    const uuid = list.transactionalEmails?.[0]?.uuid;

    if (!uuid) {
      throw new ErrorHandler("No sent email found for this message ID.", 404);
    }

    return this.brevo.transactionalEmails.getTransacEmailContent({ uuid });
  }
}
