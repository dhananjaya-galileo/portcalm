import { z } from "zod";

export const GenerateRvApplicationParamsSchema = z.object({
  batchId: z.string().min(1, "RV batch id is required").max(64),
  employeeId: z.string().min(1, "Employee id is required").max(64),
});

// dependantId is required for a DEPENDANT batch and not allowed for an EMPLOYEE batch;
// the service checks that against the batch type.
export const GenerateRvApplicationQuerySchema = z.object({
  dependantId: z.string().trim().min(1).max(64).optional(),
});

export const PcecBatchIdParamsSchema = z.object({
  batchId: z.string().uuid("Invalid PCEC batch id"),
});
