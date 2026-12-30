import { z } from "zod";

export const MarkInductionCompleteSchema = z
  .object({
    inductionCompleted: z.boolean(),
    inductionDate: z.coerce
      .date({ message: "Invalid induction date" })
      .nullable()
      .optional(),
  })
  .refine(
    (data) => !data.inductionCompleted || data.inductionDate instanceof Date,
    {
      message: "Induction completed date is required",
      path: ["inductionDate"],
    },
  )
  .strict();

export type MarkInductionCompleteInput = z.infer<
  typeof MarkInductionCompleteSchema
>;
