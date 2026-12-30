import { MailSuppressionReason } from "../../../../prisma/generated/prisma/client";

export type MappedSuppressionReason = {
  reactivate?: false;
  reason: MailSuppressionReason;
  rawEventType: string;
};

export type MappedReactivation = {
  reactivate: true;
  rawEventType: string;
};

export type MappedProviderEvent = MappedSuppressionReason | MappedReactivation;

/**
 * Backfill path uses Brevo's blocked-contacts "reason.code" values — verified directly against
 * the installed @getbrevo/brevo SDK's GetTransacBlockedContactsResponse type:
 *   hardBounce | contactFlaggedAsSpam | adminBlocked
 *   | unsubscribedViaMA | unsubscribedViaEmail | unsubscribedViaApi
 *
 * Webhook path uses Brevo's transactional-email webhook `event` field values:
 *   hard_bounce | soft_bounce | blocked | invalid_email | spam | unsubscribed
 * CONFIRM these six against your Brevo dashboard's actual webhook payload before enabling the
 * webhook in production (Transactional → Settings → Webhooks).
 */
export function mapProviderReason(
  source: "brevo",
  rawEvent: string,
): MappedProviderEvent {
  const normalized = (rawEvent || "").trim();

  switch (normalized) {
    // --- backfill: blocked-contacts reason codes ---
    case "hardBounce":
      return { reason: "HARD_BOUNCE", rawEventType: normalized };
    case "contactFlaggedAsSpam":
      return { reason: "COMPLAINT", rawEventType: normalized };
    case "adminBlocked":
      return { reason: "BLOCKED", rawEventType: normalized };
    case "unsubscribedViaMA":
    case "unsubscribedViaEmail":
    case "unsubscribedViaApi":
      return { reason: "SUPPRESSED", rawEventType: normalized };

    // --- webhook: transactional email `event` field ---
    case "hard_bounce":
      return { reason: "HARD_BOUNCE", rawEventType: normalized };
    case "soft_bounce":
      return { reason: "SOFT_BOUNCE", rawEventType: normalized };
    case "blocked":
      return { reason: "BLOCKED", rawEventType: normalized };
    case "invalid_email":
    case "invalid":
      return { reason: "INVALID", rawEventType: normalized };
    case "spam":
    case "complaint":
      return { reason: "COMPLAINT", rawEventType: normalized };
    case "unsubscribed":
      return { reason: "SUPPRESSED", rawEventType: normalized };

    default:
      // Unknown event — record as SUPPRESSED rather than throwing, so a webhook payload with
      // an event name we haven't mapped yet is never silently dropped.
      return { reason: "SUPPRESSED", rawEventType: normalized };
  }
}
