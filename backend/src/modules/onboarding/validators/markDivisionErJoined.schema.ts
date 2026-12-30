import { z } from "zod";

export const MarkDivisionErJoinedSchema = z
  .object({
    joiningDate: z.coerce.date({ message: "Invalid joining date" }),
  })
  .strict();

export type MarkDivisionErJoinedInput = z.infer<
  typeof MarkDivisionErJoinedSchema
>;
