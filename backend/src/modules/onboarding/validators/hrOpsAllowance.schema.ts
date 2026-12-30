import { z } from "zod";

// HR Ops rejects an onboarding allowance review: reason is mandatory
export const RejectAllowanceReviewSchema = z.object({
  reason: z.string().trim().min(5, "Please give a reason (at least 5 characters)").max(1000),
});

export type RejectAllowanceReviewInput = z.infer<typeof RejectAllowanceReviewSchema>;
