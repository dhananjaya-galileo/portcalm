import { z } from "zod";

export const BulkInductionBookingSchema = z
  .object({
    candidateIds: z
      .array(z.string().uuid({ message: "Invalid candidate ID" }))
      .min(1, { message: "At least one candidate must be selected" }),
    inductionBookedDate: z.coerce.date({
      message: "Invalid induction booking date",
    }),
    inductionBookingNotes: z.string().optional().nullable(),
  })
  .strict()
  .refine(
    (data) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return data.inductionBookedDate >= today;
    },
    {
      message: "Induction booking date cannot be in the past",
      path: ["inductionBookedDate"],
    },
  );

export type BulkInductionBookingInput = z.infer<
  typeof BulkInductionBookingSchema
>;
