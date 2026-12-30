import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Logger } from "../../../utils/logger";
import { logAudit } from "../../audit/hooks/manualAuditHook";
import { ConfigRepository } from "../../config/repository/config.repository";
import { ConfigKey } from "../../config/validators/config.schema";
import { type UpdateOfferAutoWithdrawSettingsInput } from "../validators/offerAutoWithdrawSettings.schema";

const logger = Logger.getInstance();

export const OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY =
  ConfigKey.OFFER_AUTO_WITHDRAW_SETTINGS;

export interface OfferAutoWithdrawActor {
  id: string;
  name?: string | null;
  email?: string | null;
}

export interface OfferAutoWithdrawSettings {
  enabled: boolean;
  /** Calendar-day deadline on which pending local offers are auto-withdrawn (default: 15 -> no response within 14 calendar days). */
  withdrawCalendarDays: number;
  updatedAt: string | null;
  updatedBy: OfferAutoWithdrawActor | null;
}

export interface OfferAutoWithdrawSettingsResponse
  extends OfferAutoWithdrawSettings {
  noResponseWindowDays: number;
  source: "database" | "default";
}

export const DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS: OfferAutoWithdrawSettings = {
  enabled: true,
  withdrawCalendarDays: 15,
  updatedAt: null,
  updatedBy: null,
};

const toPositiveInt = (value: unknown, fallback: number): number => {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 365) return fallback;
  return num;
};

export const getNoResponseWindowDays = (withdrawCalendarDays: number): number =>
  Math.max(0, withdrawCalendarDays - 1);

export const formatCalendarDaysPhrase = (days: number): string =>
  `${days} calendar ${days === 1 ? "day" : "days"}`;

export const buildAutoWithdrawReason = (withdrawCalendarDays: number): string => {
  const windowDays = getNoResponseWindowDays(withdrawCalendarDays);
  if (windowDays === 0) {
    return "Auto-Withdrawn – No Response: candidate did not respond to the offer letter on the day of issuance.";
  }
  return `Auto-Withdrawn – No Response: candidate did not respond to the offer letter within ${formatCalendarDaysPhrase(windowDays)} of issuance.`;
};

const normalizeSettings = (
  raw: unknown,
  fallbackUpdatedAt?: Date | null,
): OfferAutoWithdrawSettings => {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS,
      updatedAt: fallbackUpdatedAt ? fallbackUpdatedAt.toISOString() : null,
    };
  }
  const obj = raw as Record<string, unknown>;
  const updatedByRaw =
    obj.updatedBy && typeof obj.updatedBy === "object"
      ? (obj.updatedBy as Record<string, unknown>)
      : null;

  return {
    enabled:
      typeof obj.enabled === "boolean"
        ? obj.enabled
        : DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS.enabled,
    withdrawCalendarDays: toPositiveInt(
      obj.withdrawCalendarDays,
      DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS.withdrawCalendarDays,
    ),
    updatedAt:
      typeof obj.updatedAt === "string"
        ? obj.updatedAt
        : fallbackUpdatedAt
          ? fallbackUpdatedAt.toISOString()
          : null,
    updatedBy:
      updatedByRaw && typeof updatedByRaw.id === "string"
        ? {
            id: updatedByRaw.id,
            name:
              typeof updatedByRaw.name === "string" ? updatedByRaw.name : null,
            email:
              typeof updatedByRaw.email === "string" ? updatedByRaw.email : null,
          }
        : null,
  };
};

const withDerivedFields = (
  settings: OfferAutoWithdrawSettings,
  source: "database" | "default",
): OfferAutoWithdrawSettingsResponse => ({
  ...settings,
  noResponseWindowDays: getNoResponseWindowDays(settings.withdrawCalendarDays),
  source,
});

export class OfferAutoWithdrawSettingsService {
  constructor(private configRepository = new ConfigRepository()) {}

  async getSettings(): Promise<OfferAutoWithdrawSettingsResponse> {
    try {
      const record = await this.configRepository.getByKey(
        OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      );
      if (!record?.value) {
        return withDerivedFields(
          { ...DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS },
          "default",
        );
      }

      const parsed = JSON.parse(record.value);
      return withDerivedFields(
        normalizeSettings(parsed, record.updatedAt),
        "database",
      );
    } catch (err) {
      logger.error(
        "Failed to read offer auto-withdrawal settings from SystemConfig",
        err,
      );
      throw new ErrorHandler(
        "Unable to load offer auto-withdrawal settings from SystemConfig.",
        500,
      );
    }
  }

  /**
   * Cron-safe reader: falls back to system defaults if the database read fails.
   */
  async getSettingsSafe(): Promise<OfferAutoWithdrawSettingsResponse> {
    try {
      const record = await this.configRepository.getByKey(
        OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      );
      if (!record?.value) {
        return withDerivedFields(
          { ...DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS },
          "default",
        );
      }
      const parsed = JSON.parse(record.value);
      return withDerivedFields(
        normalizeSettings(parsed, record.updatedAt),
        "database",
      );
    } catch (err) {
      logger.warn(
        "Failed to read offer auto-withdrawal settings from SystemConfig; falling back to defaults",
        err,
      );
      return withDerivedFields(
        { ...DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS },
        "default",
      );
    }
  }

  async updateSettings(
    input: UpdateOfferAutoWithdrawSettingsInput,
    actor: OfferAutoWithdrawActor,
  ): Promise<OfferAutoWithdrawSettingsResponse> {
    let before: OfferAutoWithdrawSettings = {
      ...DEFAULT_OFFER_AUTO_WITHDRAW_SETTINGS,
    };

    try {
      const existing = await this.configRepository.getByKey(
        OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      );
      if (existing?.value) {
        before = normalizeSettings(
          JSON.parse(existing.value),
          existing.updatedAt,
        );
      }
    } catch (err) {
      logger.error(
        "Failed to read existing offer auto-withdrawal settings before saving",
        err,
      );
      throw new ErrorHandler(
        "Unable to load existing offer auto-withdrawal settings.",
        500,
      );
    }

    const nowIso = new Date().toISOString();
    const next: OfferAutoWithdrawSettings = {
      enabled: input.enabled,
      withdrawCalendarDays: input.withdrawCalendarDays,
      updatedAt: nowIso,
      updatedBy: {
        id: actor.id,
        name: actor.name ?? null,
        email: actor.email ?? null,
      },
    };

    let saved;
    try {
      saved = await this.configRepository.upsertValue(
        OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
        JSON.stringify(next),
      );
    } catch (err) {
      logger.error(
        "Failed to save offer auto-withdrawal settings to SystemConfig",
        err,
      );
      throw new ErrorHandler(
        "Failed to save offer auto-withdrawal settings to SystemConfig.",
        500,
      );
    }

    await logAudit({
      action: "UPDATE_OFFER_AUTO_WITHDRAW_SETTINGS",
      entity: "SystemConfig",
      entityId: OFFER_AUTO_WITHDRAW_SETTINGS_CONFIG_KEY,
      before,
      after: next,
    });

    return withDerivedFields(
      {
        ...next,
        updatedAt: saved?.updatedAt ? saved.updatedAt.toISOString() : nowIso,
      },
      "database",
    );
  }
}

export const offerAutoWithdrawSettingsService =
  new OfferAutoWithdrawSettingsService();
