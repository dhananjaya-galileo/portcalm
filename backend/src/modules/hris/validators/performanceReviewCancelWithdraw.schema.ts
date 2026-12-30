import { z } from "zod";

export const PerformanceReviewCancelWithdrawSchema = z
  .object({
    reason: z.string().min(1, { message: "Reason is required" }),
    type: z.enum(["CANCEL", "WITHDRAW"]).optional().default("CANCEL"),
  })
  .strict();

export type PerformanceReviewCancelWithdrawInput = z.infer<typeof PerformanceReviewCancelWithdrawSchema>;

export const PerformanceReviewCancelWithdrawDecisionSchema = z
  .object({
    comment: z.string().optional(),
  })
  .strict();

export type PerformanceReviewCancelWithdrawDecisionInput = z.infer<typeof PerformanceReviewCancelWithdrawDecisionSchema>;
