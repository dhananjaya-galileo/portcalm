import { z } from "zod";

export const SubDivisionBulkUpdateItemSchema = z.object({
  id: z.string().uuid("Invalid subdivision ID"),
  lobCode: z.string().optional(), // For reference/validation
  hrbpId: z.string().uuid("Invalid HRBP ID").nullable().optional(),
  // Full HRBP list (multiple per sub-division). When sent, the first one is
  // stored as the primary HRBP (hrbpId), overriding hrbpId.
  hrbpIds: z
    .array(z.string().uuid("Invalid HRBP ID"))
    .max(50, "Maximum 50 HRBPs per sub-division")
    .nullable()
    .optional(),
  hrbpHeadId: z.string().uuid("Invalid HRBP Head ID").nullable().optional(),
  clientServiceHeadId: z
    .string()
    .uuid("Invalid Client Service Head ID")
    .nullable()
    .optional(),
  clientServiceTeamId: z
    .string()
    .uuid("Invalid Client Service Team ID")
    .nullable()
    .optional(),
  // Full Client Service Team list (multiple members). Takes precedence over
  // the legacy single clientServiceTeamId when both are sent.
  clientServiceTeamIds: z
    .array(z.string().uuid("Invalid Client Service Team ID"))
    .max(50, "Maximum 50 Client Service Team members per sub-division")
    .nullable()
    .optional(),
  divisionErId: z.string().uuid("Invalid Division ER ID").nullable().optional(),
  divisionHeadId: z
    .string()
    .uuid("Invalid Division Head ID")
    .nullable()
    .optional(),
  shiftTime: z.array(z.string("shift time is required")),
});

export const SubDivisionBulkUpdateSchema = z.object({
  subdivisions: z
    .array(SubDivisionBulkUpdateItemSchema)
    .min(1, "At least one subdivision update is required")
    .max(100, "Maximum 100 subdivisions can be updated at once"),
});

export type SubDivisionBulkUpdateItemDto = z.infer<
  typeof SubDivisionBulkUpdateItemSchema
>;
export type SubDivisionBulkUpdateDto = z.infer<
  typeof SubDivisionBulkUpdateSchema
>;

export interface BulkUpdateResult {
  success: boolean;
  totalRequested: number;
  totalUpdated: number;
  updated: Array<{
    id: string;
    lobCode: string;
  }>;
  failed: Array<{
    id: string;
    lobCode?: string;
    reason: string;
  }>;
}
