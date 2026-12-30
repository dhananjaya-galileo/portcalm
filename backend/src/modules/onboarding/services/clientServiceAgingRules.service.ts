import { BaseService } from "../../../core/BaseService";
import { ClientServiceRepository } from "../repositories/clientService.repository";
import { ClientServiceAgingRulesBody } from "../validators/clientService.schema";
import { AGING_LABELS, AGING_RULE_CATALOG } from "./clientServiceAging.service";

/**
 * A Client Service user's own aging thresholds (requirement 10:
 * "configurable aging rules … that trigger alert notifications"). Each rule
 * is report + stage (or "ANY") + days; the daily alert job notifies the user
 * when items in their scope have waited that long.
 */
export class ClientServiceAgingRulesService extends BaseService {
  private repo = new ClientServiceRepository();

  /**
   * The catalog / labels default to Client Service's; a role with its own
   * aging report (e.g. HRBP) passes its own.
   */
  constructor(
    private catalog: {
      reportKey: string;
      label: string;
      stages: { key: string; label: string }[];
    }[] = AGING_RULE_CATALOG,
    private labels: Record<string, string> = AGING_LABELS,
  ) {
    super();
  }

  async getRules(userId: string) {
    const rules = await this.repo.findAgingRules(userId);
    return {
      rules: rules.map((r) => ({
        ...r,
        reportLabel: this.labels[r.reportKey] ?? r.reportKey,
      })),
      catalog: this.catalog,
    };
  }

  async saveRules(userId: string, body: ClientServiceAgingRulesBody) {
    const seen = new Set<string>();
    for (const rule of body.rules) {
      const entry = this.catalog.find((c) => c.reportKey === rule.reportKey);
      if (!entry) this.throwError(`Unknown report: ${rule.reportKey}`, 400);
      if (rule.stageKey !== "ANY" && !entry.stages.some((s) => s.key === rule.stageKey)) {
        this.throwError(`Unknown stage "${rule.stageKey}" for ${entry.label}`, 400);
      }
      const key = `${rule.reportKey}:${rule.stageKey}`;
      if (seen.has(key)) {
        this.throwError(`Duplicate rule for ${entry.label} / ${rule.stageKey}`, 400);
      }
      seen.add(key);
    }

    await this.repo.replaceAgingRules(userId, body.rules);
    return this.getRules(userId);
  }
}
