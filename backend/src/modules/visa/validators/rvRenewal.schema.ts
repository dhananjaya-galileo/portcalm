import { z } from "zod";
import { RENEWAL_STAGES } from "../../onboarding/utils/renewalReport";

export const BulkApproveRenewalSchema = z
  .object({
    eventIds: z.array(z.uuid()).min(1, "Select at least one renewal").max(50, "Up to 50 renewals at a time"),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict();

export type BulkApproveRenewalInput = z.infer<typeof BulkApproveRenewalSchema>;

const optionalCode = z.string().trim().min(1).max(50).optional();

export const RenewalTrackerQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  // Name, employee no. or passport
  search: z.string().trim().max(100).optional(),
  stage: z.enum(RENEWAL_STAGES).optional(),
  divisionCode: optionalCode,
  subdivisionCode: optionalCode,
  // UPCOMING: RV / contract due within the period, no renewal running; IN_PROGRESS: raised, not done
  progress: z.enum(["ALL", "UPCOMING", "IN_PROGRESS"]).default("ALL"),
});

export type RenewalTrackerQuery = z.infer<typeof RenewalTrackerQuerySchema>;

const contractYearsSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);

export const SubmitExtendRvSchema = z
  .object({
    employeeId: z.uuid(),
    contractEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "contractEndDate must be YYYY-MM-DD"),
    contractYears: contractYearsSchema,
    residenceVisaApplicationType: z.string().trim().max(100).nullish(),
    residenceVisaValidityPeriod: z.string().trim().max(50).nullish(),
    residenceVisaExpiryDate: z.string().max(50).nullish(),
  })
  .strict();

export type SubmitExtendRvInput = z.infer<typeof SubmitExtendRvSchema>;

export const BulkSubmitExtendRvSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            employeeId: z.uuid(),
            // New contract end date, same as the single extension request
            contractEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "contractEndDate must be YYYY-MM-DD"),
            // Renewal length requested; the passport validity rule depends on it
            contractYears: contractYearsSchema,
          })
          .strict(),
      )
      .min(1, "Select at least one employee")
      .max(50, "Up to 50 employees at a time"),
  })
  .strict();

export type BulkSubmitExtendRvInput = z.infer<typeof BulkSubmitExtendRvSchema>;
