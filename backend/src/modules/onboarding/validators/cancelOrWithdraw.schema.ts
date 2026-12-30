import { z } from "zod";

export const CancelOrWithdrawSchema = z
  .object({
    reason: z.string().min(1, { message: "Reason is required" }),
    type: z.enum(["CANCEL", "WITHDRAW"]).optional().default("CANCEL"),
  })
  .strict();

export type CancelOrWithdrawInput = z.infer<typeof CancelOrWithdrawSchema>;

export const ActOnCancelOrWithdrawApprovalSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT"]),
    comment: z.string().optional(),
  })
  .strict();

export type ActOnCancelOrWithdrawApprovalInput = z.infer<
  typeof ActOnCancelOrWithdrawApprovalSchema
>;

export const ReopenCandidateSchema = z
  .object({
    reason: z.string().min(1, { message: "Remark/reason is required" }),
  })
  .strict();

export type ReopenCandidateInput = z.infer<typeof ReopenCandidateSchema>;


/** Restore takes an optional remark (the client sends it with the reopen request). */
export const RestoreCandidateSchema = z
  .object({
    reason: z.string().max(1000).optional(),
  })
  .strict()
  // The client sends no body when no remark was typed.
  .optional();
