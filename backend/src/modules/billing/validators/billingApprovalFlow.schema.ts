import { z } from "zod";

const FLOW_TYPES = ["LEP", "RVP", "ONB", "HRM", "HR_REVENUE", "VISA_REVENUE"] as const;

const FlowTypeEnum = z.enum(FLOW_TYPES, {
  error: `flowType must be one of: ${FLOW_TYPES.join(", ")}`,
});

const FlowStepSchema = z.object({
  order: z.number().int().positive(),
  label: z.string().min(1, "Label is required").max(100),
  allowedRoles: z.array(z.string().min(1)).min(1, "At least one role is required"),
});

export const CreateFlowStepSchema = FlowStepSchema.extend({
  flowType: FlowTypeEnum,
}).strict();

export const UpdateFlowStepSchema = z
  .object({
    order: z.number().int().positive().optional(),
    label: z.string().min(1).max(100).optional(),
    allowedRoles: z.array(z.string().min(1)).min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const ReplaceApprovalFlowSchema = z.object({
  flowType: FlowTypeEnum,
  steps: z.array(FlowStepSchema).min(1, "At least one step is required"),
});

export const GetApprovalFlowQuerySchema = z.object({
  flowType: FlowTypeEnum.optional(),
});

export type CreateFlowStepInput = z.infer<typeof CreateFlowStepSchema>;
export type UpdateFlowStepInput = z.infer<typeof UpdateFlowStepSchema>;
export type ReplaceApprovalFlowInput = z.infer<typeof ReplaceApprovalFlowSchema>;
export type GetApprovalFlowQuery = z.infer<typeof GetApprovalFlowQuerySchema>;
