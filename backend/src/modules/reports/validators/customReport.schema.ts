import { z } from "zod";
import { CUSTOM_REPORT_DATASETS } from "../utils/customReportCatalog";

const columnKey = z.string().trim().min(1).max(64);
const dateKey = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/**
 * A report configuration. Column / filter / group / sort keys are checked
 * against the dataset's catalog in the service.
 */
export const customReportConfigSchema = z.object({
  dataset: z.enum(CUSTOM_REPORT_DATASETS),
  columns: z.array(columnKey).min(1, "Pick at least one column").max(40),
  filters: z
    .object({
      dateFrom: dateKey.optional(),
      dateTo: dateKey.optional(),
      search: z.string().trim().max(100).optional(),
      /** Categorical column key → allowed values (empty / absent = any). */
      values: z.record(columnKey, z.array(z.string().max(200)).max(500)).optional(),
    })
    .optional(),
  groupBy: columnKey.nullable().optional(),
  sort: z
    .object({
      field: columnKey,
      direction: z.enum(["asc", "desc"]).default("asc"),
    })
    .nullable()
    .optional(),
});

export const customReportRunSchema = z.object({
  config: customReportConfigSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const customReportExportSchema = z.object({
  config: customReportConfigSchema,
  format: z.enum(["csv", "xlsx", "pdf"]).default("xlsx"),
  title: z.string().trim().max(120).optional(),
});

export const customReportOptionsQuerySchema = z.object({
  dataset: z.enum(CUSTOM_REPORT_DATASETS),
});

export const savedCustomReportBodySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  config: customReportConfigSchema,
});

export const savedCustomReportIdParamSchema = z.object({
  id: z.string().uuid(),
});

export type CustomReportConfig = z.infer<typeof customReportConfigSchema>;
export type CustomReportRunBody = z.infer<typeof customReportRunSchema>;
export type CustomReportExportBody = z.infer<typeof customReportExportSchema>;
export type SavedCustomReportBody = z.infer<typeof savedCustomReportBodySchema>;
