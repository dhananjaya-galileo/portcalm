import { z } from "zod";
import { BillingCategory } from "../../../../prisma/generated/prisma/client";

// page is optional on purpose: callers that omit it get the full, unpaginated list
// (kept for older screens that still render everything client-side).
export const PendingForMeQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  categories: z
    .string()
    .transform((val) => val.split(",").map((c) => c.trim()).filter(Boolean))
    .pipe(z.array(z.enum(BillingCategory)))
    .optional(),
  // true → only reports rejected back to the first step for correction; false → excludes them
  returned: z
    .enum(["true", "false"])
    .transform((val) => val === "true")
    .optional(),
});

const BillingMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: "billingMonth must be in YYYY-MM format (e.g. 2026-03)" });

export const SubmitRevenueReportSchema = z.object({
  billingMonth: BillingMonthSchema,
});

export const RevenueReportQuerySchema = z.object({
  billingMonth: BillingMonthSchema.optional(),
  billingPeriodId: z.string().uuid().optional(),
});

export const ApprovalTrackerQuerySchema = z.object({
  billingMonth: BillingMonthSchema,
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  billingCategory: z.enum(["LEP", "RVP", "ONB", "HRM"]).optional(),
  divisionCode: z.string().trim().min(1).max(100).optional(),
  signOffState: z.enum(["SIGNED_OFF", "PENDING", "REJECTED"]).optional(),
  finalStatus: z.enum(["APPROVED", "NOT_APPROVED"]).optional(),
});

// Capped low because each report in a page carries its rows and approval signatures.
export const BulkDownloadReportsQuerySchema = z.object({
  billingMonth: BillingMonthSchema,
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(25).optional(),
});

export const MyApprovalsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

// A rejection must always carry a reason — whitespace-only is treated as missing
export const RejectReportSchema = z.object({
  reason: z
    .string({ error: "Rejection reason is required" })
    .trim()
    .min(1, "Rejection reason is required")
    .max(1000, "Rejection reason must be at most 1000 characters"),
  signatureBase64: z.string().optional(),
  useProfileSignature: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((val) => val === true || val === "true")
    .optional(),
});

export const ReportVersionParamsSchema = z.object({
  id: z.string().uuid(),
  version: z.coerce.number().int().positive(),
});

export const ApproveVersionSchema = z.object({
  notes: z.string().trim().max(1000, "Notes must be at most 1000 characters").optional(),
});

export const RejectVersionSchema = z.object({
  reason: z
    .string({ error: "Rejection reason is required" })
    .trim()
    .min(1, "Rejection reason is required")
    .max(1000, "Rejection reason must be at most 1000 characters"),
});

export const SendVersionForApprovalSchema = z.object({
  reason: z
    .string({ error: "Exclusion reason is required" })
    .trim()
    .min(1, "Exclusion reason is required")
    .max(1000, "Exclusion reason must be at most 1000 characters"),
});

export type ApprovalTrackerQuery = z.infer<typeof ApprovalTrackerQuerySchema>;
export type BulkDownloadReportsQuery = z.infer<typeof BulkDownloadReportsQuerySchema>;
export type RevenueReportQuery = z.infer<typeof RevenueReportQuerySchema>;
export type PendingForMeQuery = z.infer<typeof PendingForMeQuerySchema>;
export type MyApprovalsQuery = z.infer<typeof MyApprovalsQuerySchema>;
