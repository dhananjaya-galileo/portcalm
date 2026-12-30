import { z } from "zod";

export const PcecCoverLetterUploadSchema = z
  .object({
    dieRequestBatchId: z.string().uuid("Invalid DIE batch ID"),
  })
  .strict();

export type PcecCoverLetterUploadInput = z.infer<
  typeof PcecCoverLetterUploadSchema
>;
