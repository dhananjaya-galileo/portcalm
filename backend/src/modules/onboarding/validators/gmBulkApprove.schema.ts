import { z } from "zod";

export const MAX_GM_BULK_APPROVE = 50;

// candidateIds arrives as repeated multipart fields: a single value is parsed as a string.
export const GmBulkApproveSchema = z.object({
  candidateIds: z.preprocess(
    (v) => (typeof v === "string" ? [v] : v),
    z
      .array(z.string().uuid("Invalid candidate ID"))
      .min(1, "At least one candidate is required")
      .max(
        MAX_GM_BULK_APPROVE,
        `Cannot bulk approve more than ${MAX_GM_BULK_APPROVE} candidates at a time`,
      ),
  ),
  comment: z.string().max(2000).optional(),
});

export type GmBulkApproveDto = z.infer<typeof GmBulkApproveSchema>;
