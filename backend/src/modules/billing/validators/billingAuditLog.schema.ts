import { z } from "zod";

export const ReportSnapshotRowsQuerySchema = z.object({
  tab: z.enum(["employee", "dependents"]).default("employee"),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(15),
});
