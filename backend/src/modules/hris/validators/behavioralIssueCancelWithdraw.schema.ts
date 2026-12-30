import { z } from "zod";

export const BehavioralIssueCancelWithdrawSchema = z
  .object({
    reason: z.string().min(1, { message: "Reason is required" }),
    type: z.enum(["CANCEL", "WITHDRAW"]).optional().default("CANCEL"),
  })
  .strict();

export type BehavioralIssueCancelWithdrawInput = z.infer<typeof BehavioralIssueCancelWithdrawSchema>;

export const BehavioralIssueCancelWithdrawDecisionSchema = z
  .object({
    comment: z.string().optional(),
  })
  .strict();

export type BehavioralIssueCancelWithdrawDecisionInput = z.infer<
  typeof BehavioralIssueCancelWithdrawDecisionSchema
>;
