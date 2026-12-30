import cron from "node-cron";
import { Logger } from "../utils/logger";
import { Role } from "../config/roles";
import { UserRepository } from "../modules/user/repositories/user.repository";
import { ClientServiceNotificationService } from "../modules/user/services/clientServiceNotification.service";
import { ClientServiceRepository } from "../modules/onboarding/repositories/clientService.repository";
import {
  HRBP_AGING_LABELS,
  HRBP_AGING_RULE_CATALOG,
  HrbpAgingService,
} from "../modules/onboarding/services/hrbpAging.service";

const logger = Logger.getInstance();
const userRepository = new UserRepository();
// Aging rules are stored per user in the shared rules table.
const rulesRepository = new ClientServiceRepository();
const agingService = new HrbpAgingService();
const notifier = new ClientServiceNotificationService();

function ruleLabel(reportKey: string, stageKey: string) {
  const report = HRBP_AGING_LABELS[reportKey] ?? reportKey;
  if (stageKey === "ANY") return report;
  const stage = HRBP_AGING_RULE_CATALOG.find((c) => c.reportKey === reportKey)?.stages.find(
    (s) => s.key === stageKey,
  );
  return `${stage?.label ?? stageKey} (${report})`;
}

/**
 * HRBP aging alerts (configurable aging rules that trigger alert
 * notifications). Once a day, for every active HRBP / HRBP Head with rules,
 * counts the pending items in their ASSIGNED sub-divisions (this job runs
 * outside the all-divisions report routes) past each rule's threshold and
 * sends one summary notification.
 */
export const processHrbpAgingAlerts = async () => {
  logger.info("Running HRBP aging alert cron...");

  try {
    const [rules, hrbpIds, headIds] = await Promise.all([
      rulesRepository.findActiveAgingRules(),
      userRepository.findActiveIdsByRoles([Role.HRBP]),
      userRepository.findActiveIdsByRoles([Role.HRBP_HEAD]),
    ]);
    const heads = new Set(headIds);
    const activeUsers = new Set([...hrbpIds, ...headIds]);

    const rulesByUser = new Map<string, typeof rules>();
    for (const rule of rules) {
      // Only HRBP / HRBP Head users; Client Service rules have their own job.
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
          heads.has(userId) ? "/hrbp-head/division-reports/reports/aging" : "/hrbp/division-reports/reports/aging",
        );
        await rulesRepository.markAgingRulesAlerted(
          breaches.map((b) => b.rule.id),
          now,
        );
        notified += 1;
      } catch (err) {
        // One user's failure shouldn't stop the others' alerts.
        logger.error(`HRBP aging alert failed for user ${userId}`, err);
      }
    }

    logger.info(`HRBP aging alerts sent to ${notified} user(s)`);
  } catch (error) {
    logger.error("HRBP aging alert cron error", error);
  }
};

/** Daily at 8:30 AM, ahead of the working day. */
export const startHrbpAgingAlertCron = () => {
  cron.schedule("30 8 * * *", async () => {
    await processHrbpAgingAlerts();
  });

  logger.info("HRBP Aging Alert Cron Scheduled daily at 8:30 AM");
};
