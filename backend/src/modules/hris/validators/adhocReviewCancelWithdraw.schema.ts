import { z } from "zod";

export const AdhocReviewCancelWithdrawSchema = z
  .object({
    reason: z.string().min(1, { message: "Reason is required" }),
    type: z.enum(["CANCEL", "WITHDRAW"]).optional().default("CANCEL"),
  })
  .strict();

export type AdhocReviewCancelWithdrawInput = z.infer<typeof AdhocReviewCancelWithdrawSchema>;

export const AdhocReviewCancelWithdrawDecisionSchema = z
  .object({
    comment: z.string().optional(),
  })
  .strict();

export type AdhocReviewCancelWithdrawDecisionInput = z.infer<typeof AdhocReviewCancelWithdrawDecisionSchema>;
