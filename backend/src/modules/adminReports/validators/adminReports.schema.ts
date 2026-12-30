import { z } from "zod";
import {
  AdminReportKey,
  DEFAULT_REPORT_PAGE_SIZE,
  REPORT_PAGE_SIZE_OPTIONS,
} from "../types/adminReports.types";

const emptyToUndefined = (val: unknown) =>
  val === "" || val === null || val === undefined ? undefined : val;

const reportFiltersSchema = z.object({
  fromDate: z.preprocess(emptyToUndefined, z.string().optional()),
  toDate: z.preprocess(emptyToUndefined, z.string().optional()),
  divisionCode: z.preprocess(emptyToUndefined, z.string().optional()),
  subdivisionCode: z.preprocess(emptyToUndefined, z.string().optional()),
  departmentId: z.preprocess(
    emptyToUndefined,
    z.string().uuid().optional(),
  ),
  employeeType: z.preprocess(
    emptyToUndefined,
    z.enum(["LOCAL", "EXPAT"]).optional(),
  ),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(["ACTIVE", "INACTIVE"]).optional(),
  ),
  monthlyCategory: z.preprocess(
    emptyToUndefined,
    z.enum(["ACTIVE_EMPLOYEE", "DIVISION_ER_HEAD", "SYSTEM_USER"]).optional(),
  ),
});

const reportPageSizeSchema = z.coerce
  .number()
  .int()
  .refine(
    (value): value is (typeof REPORT_PAGE_SIZE_OPTIONS)[number] =>
      (REPORT_PAGE_SIZE_OPTIONS as readonly number[]).includes(value),
    {
      message: `limit must be one of: ${REPORT_PAGE_SIZE_OPTIONS.join(", ")}`,
    },
  );

export const analyticsQuerySchema = reportFiltersSchema.extend({
  reportKey: z.nativeEnum(AdminReportKey).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: reportPageSizeSchema.optional().default(DEFAULT_REPORT_PAGE_SIZE),
});

export type AnalyticsQueryInput = z.infer<typeof analyticsQuerySchema>;

export function extractReportFilters(
  query: AnalyticsQueryInput,
): z.infer<typeof reportFiltersSchema> {
  const {
    fromDate,
    toDate,
    divisionCode,
    subdivisionCode,
    departmentId,
    employeeType,
    status,
    monthlyCategory,
  } = query;
  return {
    fromDate,
    toDate,
    divisionCode,
    subdivisionCode,
    departmentId,
    employeeType,
    status,
    monthlyCategory,
  };
}
/** Export uses reportKey from the URL path, not query string. */
export const exportQuerySchema = reportFiltersSchema;

export const createReportScheduleSchema = z.object({
  name: z.string().min(1).max(255),
  reportKeys: z.array(z.nativeEnum(AdminReportKey)).min(1),
  filters: reportFiltersSchema.default({}),
  recipients: z.array(z.string().email()).min(1),
  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "CUSTOM"]),
  cronExpression: z.string().max(100).optional(),
  scheduledTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Time must be HH:mm")
    .default("09:00"),
  scheduledDay: z.number().int().min(0).max(31).optional(),
  timezone: z.string().max(64).default("Asia/Colombo"),
  isActive: z.boolean().default(true),
});

export const updateReportScheduleSchema = createReportScheduleSchema.partial();

export const toggleScheduleSchema = z.object({
  isActive: z.boolean(),
});

export type CreateReportScheduleInput = z.infer<typeof createReportScheduleSchema>;
export type UpdateReportScheduleInput = z.infer<typeof updateReportScheduleSchema>;
