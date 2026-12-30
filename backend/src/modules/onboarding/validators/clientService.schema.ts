import { z } from "zod";
import {
  BATCH_TYPES,
  HOLDER_KINDS,
  VISA_APPLICATION_STAGES,
} from "../utils/visaApplicationPipeline";
import { HEALTH_CHECK_STAGES, HEALTH_CHECK_TYPES } from "../utils/healthCheckReport";
import { RV_APPLICATION_STAGES, RV_APPLICATION_TYPES } from "../utils/rvApplicationReport";
import { RENEWAL_STAGES } from "../utils/renewalReport";
import { VISA_CANCELLATION_STAGES } from "../utils/visaCancellationReport";
import { REQUEST_STAGES } from "../utils/requestPipeline";
import { OTHER_REQUEST_TABS } from "../utils/otherRequestsReport";
import { DIVISION_LEVEL_TABS } from "../utils/divisionLevelReport";
import {
  CANCELLATION_BUCKETS,
  CANCELLATION_OUTCOMES,
  CANCELLATION_SOURCES,
} from "../utils/cancellationReport";

const optionalText = z.string().trim().max(100).optional();
/** Candidate / employee nationality (standard label or a stored variant). */
const optionalNationality = z.string().trim().max(50).optional();
const optionalDate = z
  .string()
  .trim()
  .max(40)
  .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Invalid date")
  .optional();

const paginationShape = {
  page: z.coerce.number().int().min(1).default(1),
  // The shared employees/candidates list view (same component HRBP Head
  // uses) fetches large unpaginated batches internally — up to 5000 to
  // derive filter-dropdown options, up to 10000 to collect export ids.
  // HRBP Head's own endpoint has no cap; this mirrors that instead of
  // artificially limiting Client Service.
  limit: z.coerce.number().int().min(1).max(10000).default(10),
  search: optionalText,
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: optionalNationality,
  fromDate: optionalDate,
  toDate: optionalDate,
  // Only read by the list export endpoints.
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
};

export const clientServiceEmployeesQuerySchema = z.object({
  ...paginationShape,
  employmentStatus: optionalText,
  department: optionalText,
  designation: optionalText,
  activeCarder: z.enum(["true", "false", "all"]).optional(),
  isExpat: z.enum(["true", "false"]).optional(),
  includeFilterOptions: z.enum(["true", "false"]).optional(),
});

export const clientServiceCandidatesQuerySchema = z.object({
  ...paginationShape,
  candidateType: z.enum(["LOCAL", "EXPAT"]).optional(),
  status: z
    .enum(["IN_PROGRESS", "APPROVED", "PENDING", "REJECTED", "all"])
    .optional(),
  currentRole: optionalText,
});

export const clientServicePoliceClearanceQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: optionalNationality,
  candidateType: z.enum(["LOCAL", "EXPAT"]).optional(),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export const clientServiceVisaApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: optionalNationality,
  search: optionalText,
  stage: z.enum(VISA_APPLICATION_STAGES).optional(),
  /** Narrows the PENDING_PCEC / PENDING_DIE view to one batch type. */
  batchType: z.enum(BATCH_TYPES).optional(),
  /** Narrows an LE / EV issuance view to candidates or dependants. */
  holderType: z.enum(HOLDER_KINDS).optional(),
  expiryWindowDays: z.coerce.number().int().min(1).max(180).default(7),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export const clientServiceHealthChecksQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    divisionCode: optionalText,
    subDivisionCode: optionalText,
    nationality: optionalNationality,
    search: optionalText,
    stage: z.enum(HEALTH_CHECK_STAGES).optional(),
    type: z.enum(HEALTH_CHECK_TYPES).optional(),
    // "month" → date is YYYY-MM (daily breakdown); "day" → date is YYYY-MM-DD.
    view: z.enum(["all", "month", "day"]).default("all"),
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}(-\d{2})?$/, "Use YYYY-MM or YYYY-MM-DD")
      .optional(),
    format: z.enum(["xlsx", "pdf"]).default("xlsx"),
  })
  .refine((q) => q.view === "all" || !!q.date, {
    message: "date is required for month / day views",
    path: ["date"],
  });

export const clientServiceRvApplicationsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    divisionCode: optionalText,
    subDivisionCode: optionalText,
    nationality: optionalNationality,
    search: optionalText,
    stage: z.enum(RV_APPLICATION_STAGES).optional(),
    type: z.enum(RV_APPLICATION_TYPES).optional(),
    // Period applies to submission or issue date: "month" → YYYY-MM, "day" → YYYY-MM-DD.
    view: z.enum(["all", "month", "day"]).default("all"),
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}(-\d{2})?$/, "Use YYYY-MM or YYYY-MM-DD")
      .optional(),
    format: z.enum(["xlsx", "pdf"]).default("xlsx"),
  })
  .refine((q) => q.view === "all" || !!q.date, {
    message: "date is required for month / day views",
    path: ["date"],
  });

export const clientServiceRenewalsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    divisionCode: optionalText,
    subDivisionCode: optionalText,
    nationality: optionalNationality,
    search: optionalText,
    stage: z.enum(RENEWAL_STAGES).optional(),
    // "Expiring" window; defaults to the 6-week renewal eligibility window.
    expiryWindowDays: z.coerce.number().int().min(1).max(365).default(42),
    // Period applies to the RV expiry date: "month" → YYYY-MM, "day" → YYYY-MM-DD.
    view: z.enum(["all", "month", "day"]).default("all"),
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}(-\d{2})?$/, "Use YYYY-MM or YYYY-MM-DD")
      .optional(),
    format: z.enum(["xlsx", "pdf"]).default("xlsx"),
  })
  .refine((q) => q.view === "all" || !!q.date, {
    message: "date is required for month / day views",
    path: ["date"],
  });

export const clientServiceCancellationsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    divisionCode: optionalText,
    subDivisionCode: optionalText,
    nationality: optionalNationality,
    search: optionalText,
    by: z.enum(CANCELLATION_BUCKETS).optional(),
    outcome: z.enum(CANCELLATION_OUTCOMES).optional(),
    source: z.enum(CANCELLATION_SOURCES).optional(),
    candidateType: z.enum(["LOCAL", "EXPAT"]).optional(),
    // Period applies to the rejection / cancellation date.
    view: z.enum(["all", "month", "day"]).default("all"),
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}(-\d{2})?$/, "Use YYYY-MM or YYYY-MM-DD")
      .optional(),
    format: z.enum(["xlsx", "pdf"]).default("xlsx"),
  })
  .refine((q) => q.view === "all" || !!q.date, {
    message: "date is required for month / day views",
    path: ["date"],
  });

export const clientServiceVisaCancellationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: optionalNationality,
  search: optionalText,
  // Which list the rows / sub-division table are for; totals cover both.
  tab: z.enum(["visa-cancellation", "le-reapply"]).default("visa-cancellation"),
  stage: z
    .union([z.enum(VISA_CANCELLATION_STAGES), z.enum(REQUEST_STAGES)])
    .optional(),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export const clientServiceOtherRequestsParamSchema = z.object({
  tab: z.enum(OTHER_REQUEST_TABS),
});

export const clientServiceOtherRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: optionalNationality,
  search: optionalText,
  // Validated against the tab's own stage keys in the service.
  stage: z.string().trim().max(64).optional(),
  candidateType: z.enum(["LOCAL", "EXPAT"]).optional(),
  // Passport tab: expiring window (default 6 months).
  expiryWindowDays: z.coerce.number().int().min(1).max(730).default(180),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export const clientServiceDivisionLevelParamSchema = z.object({
  tab: z.enum(DIVISION_LEVEL_TABS),
});

// No nationality filter: agreements and billing are per division, not per person.
export const clientServiceDivisionLevelQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  search: optionalText,
  // Validated against the tab's own stage keys in the service.
  stage: z.string().trim().max(64).optional(),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export const clientServiceAgingQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  divisionCode: optionalText,
  subDivisionCode: optionalText,
  nationality: optionalNationality,
  search: optionalText,
  // Age bucket or source report key; validated in the service.
  stage: z.string().trim().max(64).optional(),
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
});

export const clientServiceAgingRulesBodySchema = z.object({
  rules: z
    .array(
      z.object({
        // Checked against the aging rule catalog in the service.
        reportKey: z.string().trim().min(1).max(64),
        stageKey: z.string().trim().min(1).max(64).default("ANY"),
        thresholdDays: z.coerce.number().int().min(1).max(365),
        isActive: z.boolean().default(true),
      }),
    )
    .max(100),
});

export const clientServiceDashboardQuerySchema = z.object({
  nationality: optionalNationality,
});

export const clientServiceIdParamSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export type ClientServiceEmployeesQuery = z.infer<
  typeof clientServiceEmployeesQuerySchema
>;
export type ClientServiceCandidatesQuery = z.infer<
  typeof clientServiceCandidatesQuerySchema
>;
export type ClientServicePoliceClearanceQuery = z.infer<
  typeof clientServicePoliceClearanceQuerySchema
>;
export type ClientServiceDashboardQuery = z.infer<typeof clientServiceDashboardQuerySchema>;
export type ClientServiceAgingRulesBody =z.infer<typeof clientServiceAgingRulesBodySchema>;
export type ClientServiceAgingQuery =z.infer<typeof clientServiceAgingQuerySchema>;
export type ClientServiceDivisionLevelQuery = z.infer<
  typeof clientServiceDivisionLevelQuerySchema
>;
export type ClientServiceOtherRequestsQuery = z.infer<
  typeof clientServiceOtherRequestsQuerySchema
>;
export type ClientServiceVisaCancellationsQuery = z.infer<
  typeof clientServiceVisaCancellationsQuerySchema
>;
export type ClientServiceCancellationsQuery = z.infer<
  typeof clientServiceCancellationsQuerySchema
>;
export type ClientServiceRenewalsQuery =z.infer<typeof clientServiceRenewalsQuerySchema>;
export type ClientServiceRvApplicationsQuery = z.infer<
  typeof clientServiceRvApplicationsQuerySchema
>;
export type ClientServiceHealthChecksQuery = z.infer<
  typeof clientServiceHealthChecksQuerySchema
>;
export type ClientServiceVisaApplicationsQuery = z.infer<
  typeof clientServiceVisaApplicationsQuerySchema
>;
