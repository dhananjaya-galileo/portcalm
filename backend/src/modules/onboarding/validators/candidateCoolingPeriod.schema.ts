import { z } from "zod";

export const CreateCoolingPeriodSchema = z
  .object({
    blockedReason: z.string().min(1, { message: "Blocked reason is required" }),
    blockedUntil: z.coerce
      .date({ message: "Invalid blocked until date" })
      .optional(),
  })
  .strict();

export type CreateCoolingPeriodInput = z.infer<typeof CreateCoolingPeriodSchema>;
