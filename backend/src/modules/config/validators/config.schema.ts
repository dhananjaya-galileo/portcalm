import { z } from "zod";

// Known config keys. Add new ones here as new use cases come up — this keeps
// the generic key/value table from becoming a free-for-all write target.
export enum ConfigKey {
  REQUEST_NUMBER = "REQUEST_NUMBER",
  PCEC_BATCH_NUMBER = "PCEC_BATCH_NUMBER",
  PCEC_BATCH_NO = "PCEC_BATCH_NO",
  DEPENDANT_PCEC_BATCH_NUMBER = "DEPENDANT_PCEC_BATCH_NUMBER",
  DEPENDANT_PCEC_BATCH_NO = "DEPENDANT_PCEC_BATCH_NO",
  DEPENDENT_PCEC_BATCH_NUMBER = "DEPENDENT_PCEC_BATCH_NUMBER",
  DEPENDENT_PCEC_BATCH_NO = "DEPENDENT_PCEC_BATCH_NO",
  VISA_CANCELLATION_BATCH_NUMBER = "VISA_CANCELLATION_BATCH_NUMBER",
  VISA_CANCELLATION_BATCH_NO = "VISA_CANCELLATION_BATCH_NO",
  // Weeks before RV expiry that an RV extension can be requested; 0 = no restriction.
  RV_EXTENSION_WINDOW_WEEKS = "RV_EXTENSION_WINDOW_WEEKS",
  // Months ahead an RV or contract end counts as an upcoming renewal on the RV Renewal tracker.
  RV_UPCOMING_RENEWAL_MONTHS = "RV_UPCOMING_RENEWAL_MONTHS",
  // Minimum passport validity (months) required for a 1/2/3/4-year visa.
  PASSPORT_VALIDITY_MONTHS_1Y = "PASSPORT_VALIDITY_MONTHS_1Y",
  PASSPORT_VALIDITY_MONTHS_2Y = "PASSPORT_VALIDITY_MONTHS_2Y",
  PASSPORT_VALIDITY_MONTHS_3Y = "PASSPORT_VALIDITY_MONTHS_3Y",
  PASSPORT_VALIDITY_MONTHS_4Y = "PASSPORT_VALIDITY_MONTHS_4Y",
  // Maximum number of entries per batch (e.g. DIE and LE batches). Default 10.
  BATCH_ENTRY_LIMIT = "BATCH_ENTRY_LIMIT",
  // Offer auto-withdrawal settings JSON (enabled + withdrawCalendarDays) configured by Onboarding Head.
  OFFER_AUTO_WITHDRAW_SETTINGS = "OFFER_AUTO_WITHDRAW_SETTINGS",
}

/** Passport validity config key per visa length in years. */
export const PASSPORT_VALIDITY_KEYS: Record<1 | 2 | 3 | 4, ConfigKey> = {
  1: ConfigKey.PASSPORT_VALIDITY_MONTHS_1Y,
  2: ConfigKey.PASSPORT_VALIDITY_MONTHS_2Y,
  3: ConfigKey.PASSPORT_VALIDITY_MONTHS_3Y,
  4: ConfigKey.PASSPORT_VALIDITY_MONTHS_4Y,
};

// Visa period + 6 months (client rule), used until changed in System Config.
export const PASSPORT_VALIDITY_MONTHS_DEFAULTS: Record<1 | 2 | 3 | 4, number> = {
  1: 18,
  2: 30,
  3: 42,
  4: 54,
};
export const PASSPORT_VALIDITY_MONTHS_MAX = 120;

export const RV_EXTENSION_WINDOW_WEEKS_MAX = 52;
export const RV_UPCOMING_RENEWAL_MONTHS_MAX = 12;
export const BATCH_ENTRY_LIMIT_DEFAULT = 10;
export const BATCH_ENTRY_LIMIT_MAX = 100;

export const ConfigKeyParamSchema = z.object({
  key: z.enum(ConfigKey),
});

export const UpdateConfigSchema = z
  .object({
    value: z.string().regex(/^\d+$/, "value must be a numeric string"),
  })
  .strict();
