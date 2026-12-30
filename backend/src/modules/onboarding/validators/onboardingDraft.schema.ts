import { z } from "zod";

export const UpsertOnboardingDraftSchema = z.object({
  formData: z.record(z.string(), z.unknown()).default({}),
  currentStep: z.string().min(1).default("personal"),
  completedSteps: z.array(z.string()).default([]),
  partiallyFilledSteps: z.array(z.string()).default([]),
  uiState: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const UploadOnboardingDraftDocumentSchema = z.object({
  fieldName: z.string().min(1),
  documentType: z.string().min(1),
  relationWithCandidate: z.string().optional(),
  memberName: z.string().optional(),
});
