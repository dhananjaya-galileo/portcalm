import { z } from "zod";

export const BulkApprovePcecBatchesSchema = z
  .object({
    pcecBatchIds: z
      .array(z.string().uuid())
      .min(1, "Select at least one batch")
      .max(50, "Cannot approve more than 50 batches at once")
      .transform((ids) => Array.from(new Set(ids))),
    signatureBase64: z.string().min(1).optional(),
    useProfileSignature: z.boolean().optional(),
  })
  .strict()
  .refine((d) => d.signatureBase64 || d.useProfileSignature, {
    message: "CEO signature is required (upload file or use profile signature)",
  });
