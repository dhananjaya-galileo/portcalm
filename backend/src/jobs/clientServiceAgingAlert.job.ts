import cron from "node-cron";
import { Logger } from "../utils/logger";
import { Role } from "../config/roles";
import { UserRepository } from "../modules/user/repositories/user.repository";
import { ClientServiceNotificationService } from "../modules/user/services/clientServiceNotification.service";
import { ClientServiceRepository } from "../modules/onboarding/repositories/clientService.repository";
import {
  AGING_LABELS,
  AGING_RULE_CATALOG,
  ClientServiceAgingService,
} from "../modules/onboarding/services/clientServiceAging.service";

const logger = Logger.getInstance();
const userRepository = new UserRepository();
const clientServiceRepository = new ClientServiceRepository();
const agingService = new ClientServiceAgingService();
const notifier = new ClientServiceNotificationService();

function ruleLabel(reportKey: string, stageKey: string) {
  const report = AGING_LABELS[reportKey] ?? reportKey;
  if (stageKey === "ANY") return report;
  const stage = AGING_RULE_CATALOG.find((c) => c.reportKey === reportKey)?.stages.find(
    (s) => s.key === stageKey,
  );
  return `${stage?.label ?? stageKey} (${report})`;
}

/**
 * Client Service aging alerts (requirement 10: configurable aging rules that
 * trigger alert notifications). Once a day, for every active Client Service
 * user with rules, counts the pending items in their scope that have waited
 * at least each rule's threshold and sends one summary notification.
 */
export const processClientServiceAgingAlerts = async () => {
  logger.info("Running Client Service aging alert cron...");

  try {
    const [rules, clientServiceUserIds, analystUserIds] = await Promise.all([
      clientServiceRepository.findActiveAgingRules(),
      userRepository.findActiveIdsByRoles([Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM]),
      userRepository.findActiveIdsByRoles([Role.HR_DATA_ANALYST]),
    ]);
    const analysts = new Set(analystUserIds);
    const activeUsers = new Set([...clientServiceUserIds, ...analystUserIds]);

    const rulesByUser = new Map<string, typeof rules>();
    for (const rule of rules) {
      // Skip users who no longer hold a Client Service role.
      if (!activeUsers.has(rule.userId)) continue;
      rulesByUser.set(rule.userId, [...(rulesByUser.get(rule.userId) ?? []), rule]);
    }

    const now = new Date();
    let notified = 0;

    for (const [userId, userRules] of rulesByUser) {
      try {
        const breaches = await agingService.findRuleBreaches(userId, userRules);
        if (!breaches.length) continue;

        await notifier.notifyAgingThresholds(
          userId,
          breaches.map((b) => ({
            label: ruleLabel(b.rule.reportKey, b.rule.stageKey),
            count: b.count,
            thresholdDays: b.rule.thresholdDays,
          })),
          analysts.has(userId) ? "/hr-data-analyst/reports/aging" : undefined,
        );
        await clientServiceRepository.markAgingRulesAlerted(
          breaches.map((b) => b.rule.id),
          now,
        );
        notified += 1;
      } catch (err) {
        // One user's failure shouldn't stop the others' alerts.
        logger.error(`Client Service aging alert failed for user ${userId}`, err);
      }
    }

    logger.info(`Client Service aging alerts sent to ${notified} user(s)`);
  } catch (error) {
    logger.error("Client Service aging alert cron error", error);
  }
};

/** Daily at 8:30 AM, ahead of the working day. */
export const startClientServiceAgingAlertCron = () => {
  cron.schedule("30 8 * * *", async () => {
    await processClientServiceAgingAlerts();
  });

  logger.info("Client Service Aging Alert Cron Scheduled daily at 8:30 AM");
};
