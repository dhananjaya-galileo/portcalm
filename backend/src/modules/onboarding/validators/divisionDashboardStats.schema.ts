import { z } from "zod";

const dayKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), {
    message: "Invalid date",
  });

export const DivisionDashboardStatsQuerySchema = z
  .object({
    date: dayKey.optional(),
    year: z
      .string()
      .regex(/^\d{4}$/, { message: "Year must be YYYY" })
      .optional(),
  })
  .strict();

export type DivisionDashboardStatsQueryInput = z.infer<
  typeof DivisionDashboardStatsQuerySchema
>;

const scopeCode = z
  .string()
  .trim()
  .min(1)
  .max(50)
  // Real codes look like "PROD-123", "601" or "555(A)".
  .regex(/^[A-Za-z0-9_()-]+$/, { message: "Invalid code" });

const DIVISION_ER_STATS_CARDS = [
  "received",
  "activeCandidates",
  "awaitingCorrections",
  "inProgress",
] as const;

const DIVISION_HEAD_STATS_CARDS = [
  "received",
  "pending",
  "approved",
  "reverted",
  "correctionRequested",
] as const;

export type DivisionErStatsCard = (typeof DIVISION_ER_STATS_CARDS)[number];
export type DivisionHeadStatsCard = (typeof DIVISION_HEAD_STATS_CARDS)[number];

/** Optional "card + day" on the candidates list, set when a dashboard stat card
 *  is clicked (the division codes carry the dashboard's division filter). The
 *  list's other query params are not checked here. */
export const CandidatesStatsCardQuerySchema = z
  .object({
    statsCard: z
      .enum([...DIVISION_ER_STATS_CARDS, ...DIVISION_HEAD_STATS_CARDS])
      .optional(),
    statsDate: dayKey.optional(),
    statsDivisionCode: scopeCode.optional(),
    statsSubdivisionCode: scopeCode.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

const HRBP_STATS_CARDS = [
  "activeEmployees",
  "openOnboarding",
  "probation",
  "offers",
] as const;

/** Same "card + day" on the HRBP lists. */
export const HrbpStatsCardQuerySchema = z
  .object({
    statsCard: z.enum(HRBP_STATS_CARDS).optional(),
    statsDate: dayKey.optional(),
    statsDivisionCode: scopeCode.optional(),
    statsSubdivisionCode: scopeCode.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

/** Same "card + day" on the executive candidates list. */
export const ExecutiveStatsCardQuerySchema = z
  .object({
    statsCard: z.enum(["received", "pending", "approved", "reverted"]).optional(),
    statsDate: dayKey.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

/** Same "card + day" on the HR Manager approval lists. */
export const HrManagerStatsCardQuerySchema = z
  .object({
    statsCard: z
      .enum(["pendingReviews", "pendingPips", "pendingConfirmations"])
      .optional(),
    statsDate: dayKey.optional(),
    // HRBP dashboard: the division / sub-division selected when clicking.
    statsDivisionCode: scopeCode.optional(),
    statsSubdivisionCode: scopeCode.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

/** Same "card + day" on the POEA candidates list. */
export const PoeaStatsCardQuerySchema = ExecutiveStatsCardQuerySchema;

/** Same "card + day" on the employee list (HR Ops All Employees card). */
export const EmployeeListStatsCardQuerySchema = z
  .object({
    statsCard: z.enum(["employees"]).optional(),
    statsDate: dayKey.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

/** Same "card + day" on the Visa Team lists (candidates and LE batches). */
export const VisaTeamStatsCardQuerySchema = z
  .object({
    statsCard: z
      .enum(["received", "pending", "approved", "reverted", "leWorkorder"])
      .optional(),
    statsDate: dayKey.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

/** Same "card + day" on the HRBP Head candidate / employee lists. */
export const HrbpHeadStatsCardQuerySchema = z
  .object({
    statsCard: z.enum(["received", "employees"]).optional(),
    statsDate: dayKey.optional(),
    statsDivisionCode: scopeCode.optional(),
    statsSubdivisionCode: scopeCode.optional(),
  })
  .passthrough()
  .refine((q) => !q.statsCard === !q.statsDate, {
    message: "statsCard and statsDate must be sent together",
  });

/** Optional division / sub-division on the shared dashboard summary (used by the
 *  Division Head dashboard only). */
export const DashboardSummaryQuerySchema = z
  .object({
    divisionCode: scopeCode.optional(),
    subdivisionCode: scopeCode.optional(),
  })
  .passthrough();

/** Same as above, plus an optional division / sub-division for users who cover
 *  more than one (each must be inside the user's own scope). */
export const ScopedDashboardStatsQuerySchema = DivisionDashboardStatsQuerySchema.extend({
  divisionCode: scopeCode.optional(),
  subdivisionCode: scopeCode.optional(),
}).strict();

export type ScopedDashboardStatsQueryInput = z.infer<
  typeof ScopedDashboardStatsQuerySchema
>;
