import { z } from "zod";

const StepSchema = z.object({
  order: z.number().int().positive(),
  label: z.string().min(1, "Label is required").max(100),
  allowedRoles: z.array(z.string().min(1)).min(1, "At least one role is required"),
});

export const CreateExemptionFlowStepSchema = StepSchema.strict();

export const UpdateExemptionFlowStepSchema = z
  .object({
    order: z.number().int().positive().optional(),
    label: z.string().min(1).max(100).optional(),
    allowedRoles: z.array(z.string().min(1)).min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const ReplaceExemptionFlowSchema = z.object({
  steps: z.array(StepSchema).min(1, "At least one step is required"),
});

export type CreateExemptionFlowStepInput = z.infer<typeof CreateExemptionFlowStepSchema>;
export type UpdateExemptionFlowStepInput = z.infer<typeof UpdateExemptionFlowStepSchema>;
export type ReplaceExemptionFlowInput = z.infer<typeof ReplaceExemptionFlowSchema>;
