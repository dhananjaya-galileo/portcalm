import { z } from "zod";
import { Role } from "../../../config/roles";

export const CORRECTION_TARGET_ROLES = [
  // Local onboarding workflow
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_APPROVER,
  // Expat: POEA workflow
  Role.POEA_VISA_PROCESSOR,
  // Expat: LE / Entry Visa workflow
  Role.VISA_REVIEWER,
  // Shared by both expat workflows
  Role.VISA_APPROVER,
  Role.VISA_TEAM_HEAD,
] as const;

export const BulkRequestCorrectionSchema = z.object({
  candidateIds: z
    .array(z.string().uuid("Invalid candidate ID"))
    .min(1, "At least one candidate is required")
    .max(100, "Maximum 100 candidates can be processed at once"),
  targetRole: z
    .nativeEnum(Role)
    .refine((role) => (CORRECTION_TARGET_ROLES as readonly Role[]).includes(role), {
      message: "Invalid target role",
    }),
  comment: z.string().min(1, "Comment is required"),
});

export type BulkRequestCorrectionDto = z.infer<typeof BulkRequestCorrectionSchema>;
