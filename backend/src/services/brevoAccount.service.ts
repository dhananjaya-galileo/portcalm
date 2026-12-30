// services/brevoAccount.service.ts
import { BrevoClient } from "@getbrevo/brevo";
import { ENV } from "../config/env";

export interface BrevoAccountStatus {
  ok: boolean;
  /** Remaining email send credits summed across the account's email plans; null when the call failed. */
  credits: number | null;
  plans: Array<{ type: string; credits: number }>;
  error: string | null;
}

const client = new BrevoClient({
  apiKey: ENV.BREVO_API_KEY,
  timeoutInSeconds: 15,
  maxRetries: 1,
});

/**
 * Reads the Brevo account (GET /v3/account) for remaining credits.
 * In the October 2026 outage our send calls kept succeeding after credits ran out,
 * so the send path never reported a problem. This check warns before credits hit 0.
 */
export async function getBrevoAccountStatus(): Promise<BrevoAccountStatus> {
  try {
    const account = await client.account.getAccount();
    const plans = (account.plan ?? [])
      .filter((plan) => plan.type !== "sms")
      .map((plan) => ({ type: plan.type, credits: plan.credits ?? 0 }));
    const credits = plans.reduce((sum, plan) => sum + plan.credits, 0);
    return { ok: true, credits, plans, error: null };
  } catch (err) {
    return {
      ok: false,
      credits: null,
      plans: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface BrevoDeliveryStats {
  ok: boolean;
  /** Emails Brevo accepted from us in the window. */
  requests: number;
  delivered: number;
  /** Hard bounces + spam complaints: the numbers Brevo suspends accounts over. */
  badEvents: number;
  /**
   * Accepted by Brevo but with no resolved outcome yet (not delivered, bounced, blocked,
   * or invalid) — e.g. mail Brevo is holding instead of sending, such as during a credit
   * outage. Not all of this is necessarily stuck: some is just in-flight soft-bounce retry.
   */
  pending: number;
  error: string | null;
}

/**
 * Brevo's aggregated transactional report for the last `days` days including today
 * (the same data as the app's email log, summed). Used to spot emails Brevo accepted
 * but never delivered, which no send error and no credit check would reveal.
 */
export async function getBrevoDeliveryStats(days = 2): Promise<BrevoDeliveryStats> {
  try {
    const report = await client.transactionalEmails.getAggregatedSmtpReport({ days });
    const requests = report.requests ?? 0;
    const delivered = report.delivered ?? 0;
    const hardBounces = report.hardBounces ?? 0;
    const pending = Math.max(
      0,
      requests -
        delivered -
        hardBounces -
        (report.softBounces ?? 0) -
        (report.blocked ?? 0) -
        (report.invalid ?? 0),
    );
    return {
      ok: true,
      requests,
      delivered,
      badEvents: hardBounces + (report.spamReports ?? 0),
      pending,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      requests: 0,
      delivered: 0,
      badEvents: 0,
      pending: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
