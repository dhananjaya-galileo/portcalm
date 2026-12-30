import { z } from "zod";
import { HRBP_EXTRA_REPORT_TABS } from "../utils/hrbpExtraReport";

const optionalText = z.string().trim().max(100).optional();

export const hrbpExtraReportParamSchema = z.object({
  tab: z.enum(HRBP_EXTRA_REPORT_TABS),
});

export const hrbpExtraReportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: z.string().trim().max(50).optional(),
  search: optionalText,
  // Validated against the tab's own stage keys in the service.
  stage: z.string().trim().max(64).optional(),
  // EPF / ETF contribution tab: payroll month (defaults to the current month).
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export type HrbpExtraReportQuery = z.infer<typeof hrbpExtraReportQuerySchema>;
