import { z } from "zod";

// Query of GET /visa/die-request-batch/:batchId/candidates. Search and nationality are
// applied on the server over the whole batch (PP-1302).
export const DieBatchCandidatesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(10),
  search: z.string().trim().max(100).optional(),
  nationality: z.string().trim().max(60).optional(),
});
