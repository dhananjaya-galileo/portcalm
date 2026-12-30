import { Request, Response } from "express";
import crypto from "crypto";
import { ENV } from "../../../config/env";
import { Logger } from "../../../utils/logger";
import { mailSuppressionService } from "../services/mailSuppression.service";
import { mapProviderReason } from "../utils/mailProviderReasonMap";

const logger = Logger.getInstance();

function isValidBrevoToken(token: string | undefined): boolean {
  if (!token || !ENV.BREVO_WEBHOOK_TOKEN) return false;
  const provided = Buffer.from(token);
  const expected = Buffer.from(ENV.BREVO_WEBHOOK_TOKEN);
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

export class MailResilienceWebhookController {
  handleBrevoWebhook = async (req: Request, res: Response) => {
    // const token = req.query.token as string | undefined;
    const auth = req.headers.authorization as string | undefined;

    if (!auth) {
      return res.status(401).json({ message: "Missing Authorization header" });
    }

    const token = auth.replace("Bearer ", "");

    if (!isValidBrevoToken(token)) {
      logger.warn("Rejected Brevo webhook: invalid or missing token");
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    const body = req.body as { event?: string; email?: string;[key: string]: unknown };
    const { event, email } = body;

    if (!event || !email) {
      return res.status(400).json({ success: false, message: "Missing event or email" });
    }

    const mapped = mapProviderReason("brevo", event);

    if ("reactivate" in mapped && mapped.reactivate) {
      await mailSuppressionService.reactivate(email);
    } else {
      await mailSuppressionService.recordSuppressionEvent({
        email,
        reason: mapped.reason,
        source: "BREVO",
        rawEventType: mapped.rawEventType,
        rawPayload: body,
      });
    }

    return res.status(200).json({ success: true });
  };
}
