import { z } from "zod";

export const ResignationCancelWithdrawSchema = z
  .object({
    reason: z.string().min(1, { message: "Reason is required" }),
    type: z.enum(["CANCEL", "WITHDRAW"]).optional().default("CANCEL"),
  })
  .strict();

export type ResignationCancelWithdrawInput = z.infer<typeof ResignationCancelWithdrawSchema>;

export const ResignationCancelWithdrawDecisionSchema = z
  .object({
    comment: z.string().optional(),
  })
  .strict();

export type ResignationCancelWithdrawDecisionInput = z.infer<typeof ResignationCancelWithdrawDecisionSchema>;
