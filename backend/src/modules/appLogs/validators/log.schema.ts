import { z } from "zod";

export const logStreamSchema = z.object({
  date: z
    .string({ error: "date is required" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be in YYYY-MM-DD format"),
  hour: z
    .string()
    .regex(/^\d{2}$/, "hour must be a two-digit string (00–23)")
    .refine((h) => parseInt(h, 10) >= 0 && parseInt(h, 10) <= 23, {
      message: "hour must be between 00 and 23",
    }),
  type: z.enum(["combined", "error", "exceptions", "rejections"]).default("combined"),
  files: z.coerce.number().int().min(1).max(50).default(10),
});

export type LogStreamQuery = z.infer<typeof logStreamSchema>;
