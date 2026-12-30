import { z } from "zod";
import { EPF_ITEMS } from "../utils/epfTracking";

const optionalText = z.string().trim().max(100).optional();
const optionalDate = z
  .string()
  .trim()
  .max(40)
  .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Invalid date")
  .optional();

export const epfTrackingReportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: z.string().trim().max(50).optional(),
  search: optionalText,
  // Pending status / due today / overdue — one of EPF_TRACKING_STAGES.
  stage: z.string().trim().max(64).optional(),
  // Joining date range.
  fromDate: optionalDate,
  toDate: optionalDate,
  // Pending for at least this many days (since joining).
  minPendingDays: z.coerce.number().int().min(0).max(3650).optional(),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});
export type EpfTrackingReportQuery = z.infer<typeof epfTrackingReportQuerySchema>;

export const epfTrackingItemParamSchema = z.object({
  employeeId: z.string().uuid(),
  item: z.enum(EPF_ITEMS),
});

export const epfTrackingItemBodySchema = z
  .object({
    // true = mark completed, false = un-mark (marked by mistake).
    done: z.boolean(),
  })
  .strict();

export const epfTrackingSettingsBodySchema = z
  .object({
    formDays: z.number().int().min(1).max(365),
    registeredDays: z.number().int().min(1).max(365),
    bCardDays: z.number().int().min(1).max(365),
  })
  .strict();
export type EpfTrackingSettingsInput = z.infer<typeof epfTrackingSettingsBodySchema>;
