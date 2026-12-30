import cron from "node-cron";
import { Logger } from "../utils/logger";
import { DivisionsRepository } from "../modules/user/repositories/divisions.repository";
import { ClientServiceNotificationService } from "../modules/user/services/clientServiceNotification.service";
import {
  AGREEMENT_ALERT_WEEKS,
  agreementExpiryDate,
} from "../modules/onboarding/utils/divisionLevelReport";
import { daysUntil } from "../modules/onboarding/utils/otherRequestsReport";
import { toDayKey } from "../modules/onboarding/utils/healthCheckReport";

const logger = Logger.getInstance();
const divisionsRepository = new DivisionsRepository();
const clientServiceNotifier = new ClientServiceNotificationService();

/**
 * Division agreement expiry alerts for Client Service (requirement 9.1).
 *
 * Agreement expiry = signed date + validity period (years). Runs daily and
 * notifies on the exact day a division is 12, 8 or 6 weeks from expiry, so
 * each alert goes out once without needing a sent-log.
 */
export const processDivisionAgreementExpiryAlerts = async () => {
  logger.info("Running division agreement expiry alert cron...");

  try {
    const now = new Date();
    const divisions = await divisionsRepository.findDivisionsWithAgreementDates();
    let sent = 0;

    for (const d of divisions) {
      const expiry = agreementExpiryDate(d.signedDate, d.agreementValidityPeriod);
      if (!expiry) continue;

      const daysLeft = daysUntil(now, expiry);
      const weeks = AGREEMENT_ALERT_WEEKS.find((w) => w * 7 === daysLeft);
      if (!weeks) continue;

      const assignedUserIds = [
        ...new Set(
          d.subDivisions
            .flatMap((s) => [
              s.clientServiceHeadId,
              s.clientServiceTeamId,
              ...s.clientServiceTeamMembers.map((m) => m.userId),
            ])
            .filter((id): id is string => !!id),
        ),
      ];

      await clientServiceNotifier.notifyAgreementExpiry(
        { companyName: d.companyName, productCode: d.productCode },
        weeks,
        toDayKey(expiry),
        assignedUserIds,
      );
      sent += 1;
    }

    logger.info(`Division agreement expiry alerts sent for ${sent} division(s)`);
  } catch (error) {
    logger.error("Division agreement expiry alert cron error", error);
  }
};

/** Daily at 9 AM, alongside the other reminder jobs. */
export const startDivisionAgreementExpiryCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processDivisionAgreementExpiryAlerts();
  });

  logger.info("Division Agreement Expiry Cron Scheduled daily at 9 AM");
};
