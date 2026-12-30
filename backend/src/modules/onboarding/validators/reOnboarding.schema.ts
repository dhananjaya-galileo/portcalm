import { z } from "zod";

export const SubmitReOnboardingSchema = z
  .object({
    reason: z.string().min(1, { message: "Reason is required" }),
  })
  .strict();

export type SubmitReOnboardingInput = z.infer<typeof SubmitReOnboardingSchema>;

export const ActOnReOnboardingApprovalSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT"]),
    comment: z.string().optional(),
  })
  .strict();

export type ActOnReOnboardingApprovalInput = z.infer<
  typeof ActOnReOnboardingApprovalSchema
>;
