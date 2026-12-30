import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Role } from "../../../config/roles";
import { ConfigRepository } from "../repository/config.repository";
import {
  BATCH_ENTRY_LIMIT_MAX,
  ConfigKey,
  PASSPORT_VALIDITY_KEYS,
  PASSPORT_VALIDITY_MONTHS_MAX,
  RV_EXTENSION_WINDOW_WEEKS_MAX,
  RV_UPCOMING_RENEWAL_MONTHS_MAX,
} from "../validators/config.schema";

const PASSPORT_VALIDITY_KEY_SET = new Set<ConfigKey>(Object.values(PASSPORT_VALIDITY_KEYS));

// Roles besides SUPER_ADMIN that may read/edit a key. Keys not listed are Super Admin only.
const KEY_EXTRA_ROLES: Partial<Record<ConfigKey, Role[]>> = {
  [ConfigKey.RV_EXTENSION_WINDOW_WEEKS]: [Role.VISA_TEAM_HEAD],
  [ConfigKey.RV_UPCOMING_RENEWAL_MONTHS]: [Role.VISA_TEAM_HEAD],
  [ConfigKey.PASSPORT_VALIDITY_MONTHS_1Y]: [Role.VISA_TEAM_HEAD],
  [ConfigKey.PASSPORT_VALIDITY_MONTHS_2Y]: [Role.VISA_TEAM_HEAD],
  [ConfigKey.PASSPORT_VALIDITY_MONTHS_3Y]: [Role.VISA_TEAM_HEAD],
  [ConfigKey.PASSPORT_VALIDITY_MONTHS_4Y]: [Role.VISA_TEAM_HEAD],
  [ConfigKey.BATCH_ENTRY_LIMIT]: [Role.VISA_TEAM_HEAD],
};

export class ConfigService {
  private repository = new ConfigRepository();

  private normalizeKey(key: ConfigKey): ConfigKey {
    if (key === ConfigKey.PCEC_BATCH_NO) {
      return ConfigKey.PCEC_BATCH_NUMBER;
    }
    if (
      key === ConfigKey.DEPENDANT_PCEC_BATCH_NO ||
      key === ConfigKey.DEPENDENT_PCEC_BATCH_NUMBER ||
      key === ConfigKey.DEPENDENT_PCEC_BATCH_NO
    ) {
      return ConfigKey.DEPENDANT_PCEC_BATCH_NUMBER;
    }
    if (key === ConfigKey.VISA_CANCELLATION_BATCH_NO) {
      return ConfigKey.VISA_CANCELLATION_BATCH_NUMBER;
    }
    return key;
  }

  private assertCanAccess(key: ConfigKey, role: string) {
    if (role === Role.SUPER_ADMIN) return;
    if (!KEY_EXTRA_ROLES[key]?.includes(role as Role)) {
      throw new ErrorHandler("You are not authorised to access this config", 403);
    }
  }

  async getConfig(key: ConfigKey, role: string) {
    const targetKey = this.normalizeKey(key);
    this.assertCanAccess(targetKey, role);
    const config = await this.repository.getByKey(targetKey);
    if (!config) {
      throw new ErrorHandler(`Config "${targetKey}" not found`, 404);
    }
    return config;
  }

  async updateConfig(key: ConfigKey, value: string, role: string) {
    const targetKey = this.normalizeKey(key);
    this.assertCanAccess(targetKey, role);
    if (
      targetKey === ConfigKey.RV_EXTENSION_WINDOW_WEEKS &&
      Number(value) > RV_EXTENSION_WINDOW_WEEKS_MAX
    ) {
      throw new ErrorHandler(
        `RV extension restriction cannot exceed ${RV_EXTENSION_WINDOW_WEEKS_MAX} weeks`,
        400,
      );
    }
    if (targetKey === ConfigKey.RV_UPCOMING_RENEWAL_MONTHS) {
      const months = Number(value);
      if (months < 1 || months > RV_UPCOMING_RENEWAL_MONTHS_MAX) {
        throw new ErrorHandler(
          `Upcoming renewal period must be between 1 and ${RV_UPCOMING_RENEWAL_MONTHS_MAX} months`,
          400,
        );
      }
    }

    if (PASSPORT_VALIDITY_KEY_SET.has(key)) {
      const months = Number(value);
      if (months < 1 || months > PASSPORT_VALIDITY_MONTHS_MAX) {
        throw new ErrorHandler(
          `Passport validity must be between 1 and ${PASSPORT_VALIDITY_MONTHS_MAX} months`,
          400,
        );
      }
    }

    if (key === ConfigKey.BATCH_ENTRY_LIMIT) {
      const limit = Number(value);
      if (limit < 1 || limit > BATCH_ENTRY_LIMIT_MAX) {
        throw new ErrorHandler(
          `Batch entry limit must be between 1 and ${BATCH_ENTRY_LIMIT_MAX}`,
          400,
        );
      }
    }
    return this.repository.upsertValue(targetKey, value);
  }
}
